/*
 * SPDX-License-Identifier: Apache-2.0
 *
 * 网页版 Metalio（无名）板级替身：取代 metalio_main.c、metalio_board.c、metalio_media.c，
 * 以及 Metalio 硬件驱动。metalio_display.c 和 metalio_sleep.c 原样编译。
 * 触摸、TF 卡和墨水屏复用桌面模拟器的 sim_board.c / sim_epd.c；电源键、音量键、截图键由网页按下松开。
 *
 * Web Metalio board stand-ins: replace metalio_main.c, metalio_board.c, metalio_media.c and the
 * Metalio hardware drivers. metalio_display.c and metalio_sleep.c compile unchanged. Touch, the TF
 * card and the panel reuse the desktop simulator's sim_board.c / sim_epd.c; the page presses and
 * releases the power, volume and screenshot keys.
 */
#include <emscripten.h>
#include <pthread.h>
#include <string.h>

#include "metalio_board.h"
#include "reader_controls.h"
#include "reader_battery.h"
#include "reader_power_button.h"
#include "reader_media.h"
#include "reader_waveform.h"
#include "app_loop.h"
#include "app_registry.h"
#include "settings.h"
#include "sleep.h"
#include "ttf_font.h"
#include "epd_board_metalio_eink4_plus.h"
#include "cst836u.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "sim.h"
#include "esp_system.h"

void sim_set_sleep_state(int state);

/* ---- 网页按键 / keys from the page ---- */

// bit0 电源，bit1 音量上（上一页），bit2 音量下（下一页），bit3 截图键。
// bit0 power, bit1 volume up (previous), bit2 volume down (next), bit3 screenshot key.
static volatile uint8_t s_held;
static volatile int s_light_level, s_light_warmth, s_light_asleep;

EMSCRIPTEN_KEEPALIVE void web_metalio_key(int bit, int down) {
    if (bit < 0 || bit > 3) return;
    if (down) s_held |= (uint8_t)(1u << bit);
    else s_held &= (uint8_t)~(1u << bit);
}
/// 前光：亮度 0..3、冷暖 0..2、睡眠时熄灭。/ Frontlight: level 0..3, warmth 0..2, off while asleep.
EMSCRIPTEN_KEEPALIVE int web_metalio_light(void) {
    return s_light_asleep ? 0 : (s_light_level & 15) | (s_light_warmth & 15) << 4;
}

/* ---- 触摸 / touch ---- */

static cst836u_handle_t s_touch;

esp_err_t reader_touch_get_info(reader_touch_handle_t h, reader_touch_info_t* info) {
    (void)h; memset(info, 0, sizeof(*info)); info->fw = 1; return ESP_OK;
}

esp_err_t reader_touch_read(reader_touch_handle_t h, reader_touch_t* touch) {
    (void)h;
    memset(touch, 0, sizeof(*touch));
    cst836u_touch_t t;
    esp_err_t err = cst836u_read(s_touch, &t);
    if (err != ESP_OK || !t.touched) return err;
    // 网页已经给出屏幕坐标或三键坐标（y=1500），与 reader_controls_touch_xy 的输出一致。
    // The page already sends screen coordinates or key coordinates (y=1500), matching reader_controls_touch_xy's output.
    const unsigned n = t.count > 2 ? 2 : t.count;
    for (unsigned i = 0; i < n; i++) {
        touch->points[i] = (reader_touch_point_t){ .active = true, .id = (uint8_t)i, .event = 2,
            .x = t.points[i].x, .y = t.points[i].y };
    }
    touch->touched = true; touch->count = (uint8_t)n;
    touch->x = touch->points[0].x; touch->y = touch->points[0].y;
    return ESP_OK;
}

/* ---- 侧键与前光 / side keys and frontlight ---- */

static reader_key_state_t s_keys;
static uint8_t s_pending;
static bool s_sleeping;

static void sample_keys(void) {
    s_pending |= reader_controls_side_update(&s_keys, true, s_held & 15, esp_timer_get_time() / 1000);
}
bool reader_board_power_ready(void) { return true; }
// 与 metalio_board.c 相同：短按锁屏，按住 3 秒弹出关机确认。/ As in metalio_board.c: short press locks, a 3 s hold opens the power-off confirmation.
static reader_power_button_t s_power_button;
reader_power_action_t reader_board_take_power_action(void) {
    return reader_power_button_feed(&s_power_button, true, (s_held & 1) != 0, esp_timer_get_time() / 1000);
}
// 网页里没有电量计：固定显示八成电量。/ No fuel gauge on the web: always show 80 %.
void reader_battery_poll(void) {}
void reader_battery_sample(ui_battery_t* battery) { if (battery) ui_battery_update(battery, true, 800, false); }
bool reader_board_take_power(void) { sample_keys(); bool have = s_pending & 1; s_pending &= ~1; return have; }
int reader_board_take_side_key(void) {
    sample_keys();
    const int codes[] = { READER_INPUT_PREVIOUS, READER_INPUT_NEXT, READER_INPUT_SCREENSHOT };
    for (unsigned i = 0; i < 3; i++) if (s_pending & (2 << i)) { s_pending &= ~(2 << i); return codes[i]; }
    return -1;
}
esp_err_t metalio_reader_power_level(bool* down) { *down = (s_held & 1) != 0; return ESP_OK; }
void metalio_reader_clear_keys(void) { s_power_button = (reader_power_button_t){0}; memset(&s_keys, 0, sizeof(s_keys)); s_pending = 0; sample_keys(); }
void reader_board_set_light(uint8_t level, uint8_t warmth) {
    s_light_level = level; s_light_warmth = warmth; s_light_asleep = s_sleeping;
}
void metalio_reader_light_sleep(bool asleep) {
    s_sleeping = asleep;
    sim_set_sleep_state(asleep ? 1 : 0);
    reader_board_set_light(app_settings_light_level(), app_settings_light_warmth());
}
esp_err_t metalio_reader_init(void) {
    cst836u_init(NULL, NULL, &s_touch);
    metalio_reader_clear_keys();
    return ESP_OK;
}
void metalio_reader_sleep_init(void) {}
esp_err_t metalio_reader_light_wait(void) { vTaskDelay(pdMS_TO_TICKS(20)); return ESP_OK; }

/* ---- 板级硬件 / board hardware ---- */

bool epd_board_metalio_eink4_plus_ioexp_ok(void) { return true; }
bool epd_board_metalio_eink4_plus_tps_ok(void) { return true; }
bool epd_board_metalio_eink4_plus_ioexp_read_port(int port, uint8_t* value) { (void)port; *value = 255; return true; }
void epd_board_metalio_eink4_plus_tp_reset(void) {}
esp_err_t epd_board_metalio_eink4_plus_ioexp_mask_for_sleep(void) { return ESP_OK; }
bool epd_board_metalio_eink4_plus_ioexp_enable_power_wake_pin(void) { return true; }
esp_err_t epd_board_metalio_eink4_plus_ioexp_restore_keys(void) { return ESP_OK; }
void epd_board_metalio_eink4_plus_bus_hold_low(void) {}
void epd_board_metalio_eink4_plus_bus_latch_for_sleep(void) {}
void epd_board_metalio_eink4_plus_bus_restore(void) {}
// 关机：画面已显示「已关机」，网页把模拟器挂起，按电源键重新开机。
// Power off: the screen already shows "off"; the page parks the simulator and power restarts it.
void epd_board_metalio_eink4_plus_pwr_key_pulse_train(void) {
    sim_set_sleep_state(2);
    // 先等关机时那次长按松开，再等新的一次按下。/ Wait for the shutdown long press to end, then for a new press.
    while (s_held & 1) vTaskDelay(pdMS_TO_TICKS(20));
    for (;;) {
        if (s_held & 1) { while (s_held & 1) vTaskDelay(pdMS_TO_TICKS(20)); esp_restart(); }
        vTaskDelay(pdMS_TO_TICKS(30));
    }
}

/* ---- TF 卡 / TF card ---- */

esp_err_t reader_media_start_probe(void) { return ESP_OK; }
esp_err_t reader_media_get_info(reader_media_info_t* info) {
    if (!info) return ESP_ERR_INVALID_ARG;
    *info = (reader_media_info_t){ .present = sim_sd_present(), .mounted = sim_sd_mounted() };
    if (info->mounted) {
        strcpy(info->name, "SIM");
        info->capacity_bytes = 8ull << 30; info->free_bytes = 7ull << 30;
        info->error = ESP_OK;
    } else {
        info->error = ESP_ERR_NOT_FOUND;
    }
    return info->error;
}
esp_err_t reader_media_sync(void) { return ESP_OK; }
esp_err_t reader_media_remount(void) { return ESP_OK; }

/* ---- 开机 / boot (metalio_main.c) ---- */

void app_main(void) {
    ESP_LOGI("metalio_reader", "boot: web simulator");
    app_settings_init();
    metalio_reader_sleep_init();
    epd_init(&epd_board_read_pico, &E0470_DISPLAY, EPD_LUT_1K);
    epd_set_vcom(1290);
    epd_set_rotation(EPD_ROT_INVERTED_PORTRAIT);
    // 真机的 Metalio 表在网页版换成小纸的 E0470 表（reader_waveform.h 的 SIM_HOST 分支），开机先裁好。
    // The web build swaps Metalio's table for Pico's E0470 table (SIM_HOST branch of reader_waveform.h); trim it at boot.
    e0470_waveform_init();
    epd_set_leading_skip(true);
    EpdiyHighlevelState hl = epd_hl_init(&READER_WAVEFORM);
    if (metalio_reader_init() != ESP_OK) { ESP_LOGE("metalio_reader", "Board input initialization failed"); return; }
    reader_media_start_probe();
    ttf_font_init();
    epd_poweron();
    enum EpdDrawError cleared = epd_clear_checked();
    epd_poweroff();
    if (cleared != EPD_DRAW_SUCCESS) { ESP_LOGE("metalio_reader", "Initial panel clear failed: %d", cleared); return; }
    epd_hl_set_all_white(&hl);
    reader_board_set_light(app_settings_light_level(), app_settings_light_warmth());
    app_loop_run(&(app_loop_config_t){ .hl = &hl, .fb = epd_hl_get_framebuffer(&hl), .first_app = app_reader_page() });
}

/* ---- Metalio SDK 补充 / Metalio SDK extras ---- */

enum EpdDrawError epd_clear_checked(void) { epd_clear(); return EPD_DRAW_SUCCESS; }
esp_err_t rtc_gpio_hold_dis(gpio_num_t gpio) { (void)gpio; return ESP_OK; }
esp_err_t rtc_gpio_deinit(gpio_num_t gpio) { (void)gpio; return ESP_OK; }
esp_err_t esp_sleep_disable_wakeup_source(esp_sleep_wakeup_cause_t source) { (void)source; return ESP_OK; }
