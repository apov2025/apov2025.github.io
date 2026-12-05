/* SPDX-License-Identifier: Apache-2.0
 * 网页版 Metalio 板级接口：只声明固件用到的函数，实现见 web_metalio.c。
 * Web Metalio board interface: declares only what the firmware calls; implemented in web_metalio.c. */
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "esp_err.h"
#include "epdiy.h"

extern const EpdBoardDefinition epd_board_read_pico;
bool epd_board_metalio_eink4_plus_ioexp_ok(void);
bool epd_board_metalio_eink4_plus_tps_ok(void);
bool epd_board_metalio_eink4_plus_ioexp_read_port(int port, uint8_t* value);
void epd_board_metalio_eink4_plus_tp_reset(void);
esp_err_t epd_board_metalio_eink4_plus_ioexp_mask_for_sleep(void);
bool epd_board_metalio_eink4_plus_ioexp_enable_power_wake_pin(void);
esp_err_t epd_board_metalio_eink4_plus_ioexp_restore_keys(void);
void epd_board_metalio_eink4_plus_bus_hold_low(void);
void epd_board_metalio_eink4_plus_bus_latch_for_sleep(void);
void epd_board_metalio_eink4_plus_bus_restore(void);
void epd_board_metalio_eink4_plus_pwr_key_pulse_train(void);
