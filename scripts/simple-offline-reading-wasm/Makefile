# SPDX-License-Identifier: Apache-2.0
# 把「离线阅读」固件编译成网页版（WebAssembly）。固件仓库里的 main/ 和 sim/ 的硬件替身原样编译，
# 只把 SDL 窗口（sim_main.c、sim_shell.c）换成 src/web_main.c。
# Build the Offline Reading firmware for the web (WebAssembly). The firmware repository's main/
# and the sim/ hardware stand-ins compile unchanged; only the SDL window (sim_main.c, sim_shell.c)
# is replaced by src/web_main.c.
#
#   source ~/emsdk/emsdk_env.sh
#   make            # 构建小纸 Pico / build Read Pico
#   make install    # 复制到网站产品页 / copy into the catalog product page

FW ?= /Users/Ke/aura_view
# DEVICE=pico（小纸，默认）或 DEVICE=metalio（无名）。/ DEVICE=pico (Read Pico, default) or DEVICE=metalio.
DEVICE ?= pico
OUT ?= ../../catalog/product/offline-reading/sim/$(DEVICE)
BUILD := build/$(DEVICE)
CC := emcc
# 网页模拟器默认用霞鹜臻楷（界面和阅读），由 make_fonts.py 从完整字体裁出；需要装了 fontTools 的 Python。
# The web simulator defaults to LXGW ZhenKai (interface and reading), cut from the full font by make_fonts.py;
# needs a Python with fontTools.
ZHENKAI ?= $(abspath ../../霞鹜臻楷-SlaGB.ttf)
FONT_PY ?= python3
FONTS := $(BUILD)/fonts
DICT ?= $(HOME)/Documents/Codex/2026-11-15/bang/work/qq-web-final2/好小纸-小纸Pico-2026.11.23-preview/2_SD卡上需要加的文件/dict/offline.dict

INCLUDES := \
  -I$(FW)/sim/idf -I$(FW)/sim/src \
  -I$(FW)/main -I$(FW)/main/app -I$(FW)/main/apps -I$(FW)/main/font \
  -I$(FW)/main/ui -I$(FW)/main/factory -I$(FW)/main/book -I$(FW)/main/dictionary \
  -Ithird_party/cJSON \
  -I$(FW)/components/epdiy/src -I$(FW)/components/epdiy/include \
  -I$(FW)/components/e0470_epaper_waveform/include \
  -I$(FW)/components/e0470_epaper_waveform/waveforms \
  -I$(FW)/components/continuous_du/include \
  -I$(FW)/components/cst836u/include \
  -I$(FW)/components/sc7a20h/include \
  -I$(FW)/components/fca9555/include \
  -I$(FW)/components/sy7636a/include \
  -I$(FW)/components/read_pico/include \
  -I$(FW)/components/read_pico_pmu/include \
  -I$(FW)/components/read_pico_search/include \
  -I$(FW)/components/read_pico_transfer/include

CFLAGS = -O2 -pthread -sUSE_ZLIB=1 -std=gnu17 -DSIM_HOST=1 -Wall -Wno-unused-function -Wno-unused-variable \
  -Wno-format -Wno-deprecated-non-prototype -Wno-strict-prototypes -Wno-unused-but-set-variable \
  $(DEVICE_INCLUDES) $(INCLUDES) $(DEVICE_DEFS) -DREADER_SIM_VERSION=\"$(shell cat $(FW)/version.txt)\"

FW_SRCS := \
  $(wildcard $(FW)/main/*.c) \
  $(wildcard $(FW)/main/app/*.c) \
  $(FW)/main/board/reader_controls.c \
  $(FW)/main/board/reader_screenshot.c $(FW)/main/board/reader_wallpaper.c $(FW)/main/board/reader_clock.c \
  $(FW)/main/apps/app_reader.c $(FW)/main/apps/app_wifi_transfer.c $(FW)/main/apps/app_usb_transfer.c \
  $(wildcard $(FW)/main/apps/app_tetris.c) $(FW)/main/apps/app_word_guess.c \
  $(wildcard $(FW)/main/games/*.c) \
  $(wildcard $(FW)/main/ui/*.c) \
  $(wildcard $(FW)/main/font/*.c) \
  $(wildcard $(FW)/main/factory/*.c) \
  $(wildcard $(FW)/main/book/*.c) \
  $(wildcard $(FW)/main/dictionary/*.c) \
  $(wildcard $(FW)/main/annotations/*.c) \
  $(FW)/main/book/vendor/tjpgd.c \
  $(FW)/components/epdiy/src/epdiy.c \
  $(FW)/components/epdiy/src/highlevel.c \
  $(FW)/components/epdiy/src/displays.c \
  $(FW)/components/e0470_epaper_waveform/e0470_epaper_waveform.c \
  $(FW)/components/e0470_epaper_waveform/e0470_waveform_trim.c \
  $(FW)/components/read_pico_search/read_pico_search.c \
  $(FW)/components/read_pico/read_pico_init.c \
  $(FW)/components/read_pico/read_pico_epd_timing.c \
  $(FW)/components/continuous_du/continuous_du.c \
  $(FW)/components/sc7a20h/sc7a20h.c \
  $(FW)/components/sy7636a/sy7636a.c \
  third_party/cJSON/cJSON.c

# Metalio 与固件 main/CMakeLists.txt 一致：去掉小纸专有的应用，加上 Metalio 板级文件。
# Metalio follows the firmware's main/CMakeLists.txt: drop Pico-only apps, add the Metalio board files.
METALIO_DROP := app_main.c display.c sleep.c apps/app_word_guess.c games/reader_word_guess.c \
  factory/pmu_selftest.c factory/vcom_setup.c
ifeq ($(DEVICE),metalio)
FW_SRCS := $(filter-out $(addprefix $(FW)/main/,$(METALIO_DROP)),$(FW_SRCS)) \
  $(FW)/main/board/metalio_display.c $(FW)/main/board/metalio_sleep.c
DEVICE_SRCS := src/metalio/web_metalio.c
DEVICE_INCLUDES := -Isrc/metalio -I$(FW)/main/board -include src/metalio/metalio_shim.h -I$(FW)/components/epdiy/src/output_lcd
DEVICE_DEFS := -DREADER_METALIO=1 -DMETALIO_PIN_PROFILE=\"web\"
# 两台设备内置同样的书和字体（《梦溪笔谈》《时间机器》），说明书各用各的。
# Both devices have the same built-in books and font (Mengxi Bitan, The Time Machine); each keeps its own guide.
SEED_MANUAL := $(FW)/builtin/metalio
else
DEVICE_SRCS :=
SEED_MANUAL := $(FW)/builtin/pico
endif
SEED_SRC := $(FW)/builtin/pico

SIM_SRCS := $(FW)/sim/src/sim_board.c $(FW)/sim/src/sim_epd.c $(FW)/sim/src/sim_idf.c $(FW)/sim/src/sim_reader_usb.c

objname = $(BUILD)/$(subst /,_,$(subst $(FW)/,,$(1:.c=.o)))
FW_OBJS := $(foreach s,$(FW_SRCS),$(call objname,$(s)))
SIM_OBJS := $(foreach s,$(SIM_SRCS),$(call objname,$(s)))
WEB_OBJ := $(BUILD)/web_main.o $(patsubst src/%.c,$(BUILD)/web_%.o,$(DEVICE_SRCS))
ASSET_OBJ := $(BUILD)/assets.o

# 机身存储和模拟 TF 卡的初始内容，打包进 .data，首次启动时由网页复制进持久存储。
# Initial internal storage and TF card contents, packed into .data and copied into persistent storage on first boot.
SEED := $(BUILD)/seed
LDFLAGS := -pthread -sUSE_ZLIB=1 -sPTHREAD_POOL_SIZE=8 -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=128MB -sMAXIMUM_MEMORY=1GB \
  -sSTACK_SIZE=1MB -sDEFAULT_PTHREAD_STACK_SIZE=2MB -sMODULARIZE=1 -sEXPORT_NAME=createReader \
  -sENVIRONMENT=web,worker -sEXIT_RUNTIME=0 -lidbfs.js \
  -sEXPORTED_RUNTIME_METHODS=FS,IDBFS,ENV,HEAPU8,wasmMemory,addRunDependency,removeRunDependency,UTF8ToString,ccall,cwrap \
  -sEXPORTED_FUNCTIONS=_main,_malloc,_free -sINCOMING_MODULE_JS_API=locateFile,print,printErr,preRun,postRun,onAbort,mainScriptUrlOrBlob \
  --preload-file $(SEED)@/seed

all: $(BUILD)/reader.js

$(BUILD)/reader.js: $(FW_OBJS) $(SIM_OBJS) $(WEB_OBJ) $(ASSET_OBJ) seed
	$(CC) -o $@ $(FW_OBJS) $(SIM_OBJS) $(WEB_OBJ) $(ASSET_OBJ) $(LDFLAGS)

define compile_rule
$(call objname,$(1)): $(1)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) -include $(FW)/sim/idf/sim_fs.h -c $(1) -o $$@
endef
$(foreach s,$(FW_SRCS),$(eval $(call compile_rule,$(s))))

# sim_idf.c 用 execv 重启；网页版改为通知网页。/ sim_idf.c restarts via execv; the web build notifies the page instead.
define sim_rule
$(call objname,$(1)): $(1)
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) -Dexecv=web_execv -include src/web_shim.h -c $(1) -o $$@
endef
$(foreach s,$(SIM_SRCS),$(eval $(call sim_rule,$(s))))

$(BUILD)/web_main.o: src/web_main.c
	@mkdir -p $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/web_metalio/%.o: src/metalio/%.c
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -include $(FW)/sim/idf/sim_fs.h -c $< -o $@

$(FONTS)/builtin.ttf: make_fonts.py $(ZHENKAI) $(FW)/main/assets/builtin.ttf $(wildcard $(FW)/builtin/pico/books/*.epub $(FW)/builtin/*/manual/*.epub)
	$(FONT_PY) make_fonts.py $(ZHENKAI) $(FW) $(DEVICE) $(FONTS)

# 固件的嵌入资源，只把界面字体换成臻楷。/ The firmware's embedded assets, with only the interface font swapped for ZhenKai.
$(ASSET_OBJ): gen_assets.py $(wildcard $(FW)/main/assets/*) $(FONTS)/builtin.ttf
	@mkdir -p $(BUILD)/assets
	cp -R $(FW)/main/assets/. $(BUILD)/assets/ && cp $(FONTS)/builtin.ttf $(BUILD)/assets/builtin.ttf
	python3 gen_assets.py $(BUILD)/assets $(BUILD)/assets.s
	$(CC) -c $(BUILD)/assets.s -o $@

seed: $(FONTS)/builtin.ttf
	rm -rf $(SEED) && mkdir -p $(SEED)/flash/books $(SEED)/flash/fonts $(SEED)/sdcard/books $(SEED)/sdcard/fonts
	cp $(SEED_SRC)/books/*.epub $(SEED)/flash/books/
	cp "$(FONTS)/霞鹜臻楷.ttf" licenses/LXGW-ZhenKai-OFL.txt $(SEED)/flash/fonts/
	mkdir -p $(SEED)/flash/manual && cp $(SEED_MANUAL)/manual/* $(SEED)/flash/manual/

# 模拟 TF 卡上的词库：只留自带书和说明书里出现的词，压缩后单独下载。需要完整的 offline.dict（分享包 dict/ 里）。
# The simulated TF card's dictionary: only words that appear in the built-in books and guides, downloaded
# separately and compressed. Needs the full offline.dict (in the share package's dict/).
$(BUILD)/offline.dict.gz: make_dict.py $(DICT) $(wildcard $(FW)/builtin/pico/books/*.epub $(FW)/builtin/*/manual/*.epub)
	python3 make_dict.py "$(DICT)" $(FW) $(BUILD)/offline.dict && gzip -9nf $(BUILD)/offline.dict

install: all $(BUILD)/offline.dict.gz
	mkdir -p $(OUT)
	cp $(BUILD)/reader.js $(BUILD)/reader.wasm $(BUILD)/reader.data $(BUILD)/offline.dict.gz $(OUT)/

clean:
	rm -rf $(BUILD)

.PHONY: all seed install clean
