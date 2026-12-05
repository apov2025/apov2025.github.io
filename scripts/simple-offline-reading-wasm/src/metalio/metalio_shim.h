/* SPDX-License-Identifier: Apache-2.0
 * 网页版 Metalio 编译时强制包含：Metalio 专有 SDK 函数的声明，实现见 web_metalio.c。
 * Force-included for the web Metalio build: declarations of Metalio-only SDK calls, implemented in web_metalio.c. */
#pragma once
#include "sim_idf.h"
#include "epdiy.h"
enum EpdDrawError epd_clear_checked(void);
esp_err_t rtc_gpio_hold_dis(gpio_num_t gpio);
esp_err_t rtc_gpio_deinit(gpio_num_t gpio);
esp_err_t esp_sleep_disable_wakeup_source(esp_sleep_wakeup_cause_t source);
