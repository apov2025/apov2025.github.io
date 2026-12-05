/* SPDX-License-Identifier: Apache-2.0
 * 网页版编译 sim/src 时强制包含：execv 改由网页处理。
 * Force-included when compiling sim/src for the web: execv is handled by the page. */
#pragma once
int web_execv(const char* path, char* const argv[]);

/* 浏览器的 libc 没有 arc4random，改用 getentropy。/ The browser libc lacks arc4random; use getentropy instead. */
#include <stdint.h>
uint32_t web_arc4random(void);
#define arc4random web_arc4random
