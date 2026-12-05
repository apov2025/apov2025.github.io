/*
 * SPDX-License-Identifier: Apache-2.0
 *
 * 网页版入口：取代桌面模拟器的 sim_main.c（SDL 窗口）。固件的 app_main() 仍跑在自己的线程里，
 * 网页通过下面几个导出函数取画面、送触摸和按键。
 *
 * Web entry point, replacing the desktop simulator's sim_main.c (SDL window). The firmware's
 * app_main() still runs on its own thread; the page fetches frames and sends touches and keys
 * through the exported functions below.
 */
#include <emscripten.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "epdiy.h"
#include "sim.h"

void app_main(void);

static uint8_t s_native[SIM_PANEL_H * SIM_PANEL_W];
static uint8_t s_view[SIM_VIEW_H * SIM_VIEW_W];
static volatile int s_restart_requested;

static void* firmware_thread(void* arg) {
    (void)arg;
    app_main();
    fprintf(stderr, "[web] app_main returned\n");
    return NULL;
}

/* 固件要求重启（锁屏后唤醒、关机后开机）：通知网页，由网页同步存储后重新载入整个模拟器。
 * The firmware asks for a restart (wake from soft sleep, power on): tell the page, which syncs
 * storage and loads the whole simulator again. */
int web_execv(const char* path, char* const argv[]) {
    (void)path; (void)argv;
    s_restart_requested = 1;
    for (;;) pthread_exit(NULL);
}

uint32_t web_arc4random(void) {
    uint32_t v = 0;
    if (getentropy(&v, sizeof(v)) != 0) v = (uint32_t)rand();
    return v;
}

EMSCRIPTEN_KEEPALIVE int web_restart_requested(void) { return s_restart_requested; }

EMSCRIPTEN_KEEPALIVE void web_start(void) {
    static int started;
    if (started) return;
    started = 1;
    /* 有 argv 时 esp_restart() 才走 execv（即 web_execv），否则直接 _exit 掉整个运行时。
     * esp_restart() only goes through execv (web_execv) when argv is set; otherwise it _exits the runtime. */
    static char* argv[] = { "reader", NULL };
    sim_set_argv(argv);
    pthread_t fw;
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr, 4 * 1024 * 1024);
    pthread_create(&fw, &attr, firmware_thread, NULL);
    pthread_attr_destroy(&attr);
}

/* 把面板原生朝向的画面转成手持方向。/ Rotate the native panel image to the as-held orientation. */
static void rotate_to_view(void) {
    const enum EpdRotation rot = epd_get_rotation();
    for (int ly = 0; ly < SIM_VIEW_H; ly++) {
        for (int lx = 0; lx < SIM_VIEW_W; lx++) {
            int nx, ny;
            if (rot == EPD_ROT_PORTRAIT) {
                nx = SIM_PANEL_W - 1 - ly;
                ny = lx;
            } else {
                nx = ly;
                ny = SIM_PANEL_H - 1 - lx;
            }
            s_view[ly * SIM_VIEW_W + lx] = s_native[ny * SIM_PANEL_W + nx];
        }
    }
}

/* 有新画面时返回新的代号并更新 web_view_buffer()；没有变化返回 0。
 * Returns the new generation and refreshes web_view_buffer() when the image changed, else 0. */
EMSCRIPTEN_KEEPALIVE uint32_t web_poll_frame(uint32_t shown_gen) {
    const uint32_t gen = sim_panel_snapshot(s_native);
    if (gen == shown_gen) return 0;
    rotate_to_view();
    return gen ? gen : 1;
}

EMSCRIPTEN_KEEPALIVE uint8_t* web_view_buffer(void) { return s_view; }
EMSCRIPTEN_KEEPALIVE int web_view_width(void) { return SIM_VIEW_W; }
EMSCRIPTEN_KEEPALIVE int web_view_height(void) { return SIM_VIEW_H; }

/* 触摸：坐标是手持方向的屏幕像素；key 0..2 是屏幕下方三个触摸键。
 * Touch in as-held screen pixels; key 0..2 are the three touch keys below the screen. */
EMSCRIPTEN_KEEPALIVE void web_touch(int down, int x, int y) { sim_touch_set(down ? 1 : 0, x, y, 0, 0); }
EMSCRIPTEN_KEEPALIVE void web_key(int key, int down) {
    if (down) sim_touch_set(1, 80 + 160 * key, SIM_KEY_TOUCH_Y, 0, 0);
    else sim_touch_set(0, 0, 0, 0, 0);
}
EMSCRIPTEN_KEEPALIVE void web_power(void) { sim_power_key_press(); }
EMSCRIPTEN_KEEPALIVE int web_sleep_state(void) { return sim_sleep_state(); }
EMSCRIPTEN_KEEPALIVE void web_set_realtime(int on) { sim_set_realtime(on != 0); }
EMSCRIPTEN_KEEPALIVE void web_card(int present) { sim_sd_set_present(present != 0); }

/* 最近一次刷新的信息，写成一行文字给网页显示。/ Last refresh info as one line of text for the page. */
EMSCRIPTEN_KEEPALIVE const char* web_refresh_info(void) {
    static char line[96];
    sim_refresh_info_t info;
    sim_panel_info(&info);
    snprintf(line, sizeof(line), "%s|%d|%d|%d", info.mode, info.phases, info.est_ms, info.count);
    return line;
}

int main(void) {
    /* 固件线程由网页在文件系统准备好之后用 web_start() 启动。
     * The page starts the firmware thread with web_start() once the file system is ready. */
    emscripten_exit_with_live_runtime();
    return 0;
}
