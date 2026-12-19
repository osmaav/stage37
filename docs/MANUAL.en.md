# Stage 37 v1.0 User Guide

Stage 37 turns your M-VAVE SMK-37 Pro, SMK-37 Elite, or MKE-P37 into a stage keyboard. Assign up to eight sounds to the pads, play one sound or layer two, or switch to a USB MIDI controller.

Stage 37 is free, open-source firmware (GPL-3.0). It is not affiliated with M-VAVE. You install it at your own risk. Support for the SMK-37 Elite and MKE-P37 is new and still being tested.

## Play and layer sounds

| Control | What it does |
| --- | --- |
| Upper pads (1–8) | Select the main sound. |
| Lower pads | Add the corresponding sound as a layer. Press the same pad again to turn the layer off. |
| Hold a sound's pad for 3 seconds | Save that sound's cutoff, effect, reverb, release, octave, and volume. The display shows `AJUSTES SALVOS` (settings saved). |
| Hold both arrow buttons for 3 seconds | Clear the saved settings for the current sound and restore its factory defaults. |

If you haven't saved a sound's settings, it returns to its factory defaults when you switch sounds. After you turn the keyboard off and back on, it returns to its previous state.

### Knobs

| Control | What it does |
| --- | --- |
| Knob 1 | Main sound cutoff (brightness). |
| Knob 2 | Layer cutoff. |
| Knob 3 | Piano release: how long a note takes to fade after you release the key. |
| Knob 4 | Sound-specific effect: chorus, tremolo, Leslie, or stereo width, depending on the sound. |
| Knob 5 | Reverb room size, from a small room to a cathedral. The room size doesn't change until you move this knob. |
| Knob 6 | Key sensitivity: light, normal, heavy, or fixed. |
| Knob 7 | Transpose from −12 to +12 semitones. The display shows `TOM` while transpose is active. |
| Knob 8 | Master volume. |

The display shows knobs 1–4 by default. Press **KNOB BANK** to switch to knobs 5–8 or back. When you move a knob that isn't on screen, its value appears in the top bar.

### Faders

| Control | What it does |
| --- | --- |
| Fader 1 | Main sound volume. |
| Fader 2 | Layer volume. |
| Fader 3 | Main sound reverb. |
| Fader 4 | Layer reverb. |

### Buttons and modulation wheel

| Control | What it does |
| --- | --- |
| Arrow buttons `<` and `>` | When a layer is on, select which sound knob 4 and the octave buttons adjust. |
| **OCTAVE −** and **OCTAVE +** | Shift the selected sound by up to two octaves in either direction. The button stays lit while the octave is shifted. Sounds start at their normal octave. To make a sound load at a different octave, set it and hold its pad for 3 seconds. In controller mode, these buttons shift the octave of the keys. |
| **KNOB BANK** | Switch the display between knobs 1–4 and knobs 5–8. |
| **GLOBE** | Enter or exit controller mode. |
| **NOTE REPEAT** | Switch the organ's Leslie between slow and fast. |
| **PATCH** | Show processor load, sounding notes, and audio dropouts on the display. |
| Modulation wheel | Add vibrato. On pad and string sounds, it also opens the filter. |

### What to expect when layering

Layering two sounds doubles the workload on the keyboard's processor. Piano layers well with strings, pads, or flute. The Leslie organ is the most demanding sound. It plays well on its own, but layering it with piano or a DX sound can cause brief crackles, especially with full chords or the sustain pedal. Play fewer notes at once or use the organ on its own.

## Choose and preview sounds on the website

1. Open **Sounds** and select your keyboard model. Select a pad; the selected slot is highlighted in green.
2. In the library, choose a category and click a sound to preview it. Select **Assign to Pad** to put it in the highlighted slot.
3. Play with the mouse, with your computer keys (`A W S E D F T G Y H U J K`), or with your keyboard connected over USB. For USB, select **Connect Keyboard** and allow MIDI access when prompted.
4. Use the on-screen upper pads to select a main sound and the lower pads to try a layer. Drag the on-screen pitch and modulation wheels, knobs, and faders up or down. The preview uses the same sound engine as the keyboard.
5. Use one to eight pads. Select **×** to remove a sound; an empty slot uses no sound memory. Pick a light color for each loaded pad and check the memory meter before sending your setup.

### Import your own sounds

| Source | What to do |
| --- | --- |
| Yamaha DX7 (`.syx`) | Load a 32-sound bank. Each sound takes up less than 1 KB. |
| SoundFont (`.sf2`) | Load the file, search for and select a sound, then choose a target size and select **Convert**. The site shrinks it to fit. Use the memory meter to check available space, or choose **Use All Free Space**. Organs, pads, strings, and synths work well. |
| Recorded audio (`.wav`, `.mp3`) | Set a target size, then load a recording of a single note. The site detects the pitch and creates a loop. |

Preview imported sounds before assigning them to a pad. If your setup is too big for the keyboard, remove a sound or use a smaller one.

### Save or send a setup

- Use **Save Configuration** to save the pad setup, layer, and controller map in one file. Use **Open Configuration** to load it again. Keep a file for each show if you use different setups. Use the reset option to start over with the defaults.
- On your first installation, start with **Install** and verify the original M-VAVE V016 firmware. If Stage 37 is already installed, build a new setup in **Sounds** and choose **Send to Keyboard**. This reinstalls Stage 37 with the current sounds, pad colors, and controller map.
- Keep the USB cable connected and the keyboard powered on while writing. Leave the tab open and keep the computer awake. Writing takes a few minutes, and the keyboard restarts automatically.

## Use USB MIDI controller mode

Press **GLOBE** to enter or exit controller mode. In this mode, the internal sound is muted, and the keys send MIDI notes over USB on channel 1.

In the website's **Controller** tab, configure pads 1–8 on the upper row and 9–16 on the lower row. Each pad can have its own light color and MIDI message type:

| Pad type | What it sends |
| --- | --- |
| **Note** | The assigned MIDI note. |
| **CC Momentary** | 127 when pressed; 0 when released. |
| **CC Toggle** | Alternates between 127 and 0 on each press. |
| **Program Change** | A program number from 1 to 128. If you set Bank Select MSB or LSB, the pad sends the bank value before the program change. Leave a field blank to skip it. |

Knobs and faders send the MIDI CC numbers you assign. Knob 5 does not send MIDI. Use **Save Map** and **Open Map** to keep separate maps for different keyboards, modules, or software. The map loaded on the site when you install or send a setup is the one written to the keyboard. Stage 37 v1.0 does not store multiple controller maps on the keyboard or support Bluetooth MIDI or onboard synth editing.

## Install or update Stage 37

The first installation requires the original M-VAVE **V016** firmware for your exact model. Older versions such as **V013** and **V015** can cause the installation to stall. A keyboard already running Stage 37 can receive another Stage 37 setup without returning to V016 first.

**The browser installer does not make a backup.** Installing replaces the firmware and overwrites stored settings and sounds. If you want to keep a copy of what is on the keyboard, use the M-Flasher backup method below before writing Stage 37.

### Check the version and prepare

1. Open the site in **Google Chrome** on a computer or an Android phone. The browser installer does not work on iPhone or iPad.
2. Plug in the keyboard with a **USB data cable**. Close other apps or tabs using it. When Chrome asks for access to MIDI devices, select **Allow**.
3. In **Install**, select **Check My Keyboard Version**. If the keyboard is still on older M-VAVE firmware, update it to V016 before continuing.

### Update older M-VAVE firmware to V016

**Official method (M-UPGRADE):** From the [M-VAVE downloads page](https://www.m-vave.com/download), download **M-UPGRADE** and the **V016** file for your exact model under **Firmware PC**. Connect the keyboard over USB, open M-UPGRADE, select the file, and update.

**Browser method (still being tested):** Use this method if the keyboard is running older M-VAVE firmware.

1. Download the original V016 `.fwsc` file: [SMK-37 Pro](https://yms-file-store.oss-cn-hongkong.aliyuncs.com/software/firmware/SMK-37Pro/SMK-37%20Pro_016.fwsc), [SMK-37 Elite](https://yms-file-store.oss-cn-hongkong.aliyuncs.com/software/firmware/SMK-37Elite/SMK-37%20Elite_016.fwsc), or [MKE-P37 from M-VAVE Downloads](https://www.m-vave.com/download).
2. In the V016 section of **Install**, select or drop in the downloaded file without changing it. The site checks that it is the correct official V016 file and sends it to the keyboard; it does not store or distribute the file.
3. With the keyboard connected and other MIDI apps closed, select **Install V016 on Keyboard**. Keep the power and USB cable connected until it finishes. If the keyboard still won't accept the file after you power-cycle it and retry, use M-UPGRADE.

### Install from the browser

1. In **Install**, select your keyboard model and choose **Install on Keyboard**. If the site detects a different supported model, it switches to that model automatically.
2. Read and confirm any installer warnings. Leave the tab open, keep the computer awake, and do not unplug or power off the keyboard while writing. Wait for the completion message (`Pronto` means Done), then let the keyboard restart on its own.
3. The default setup includes eight sounds on the pads. To change them later, use **Sounds** and **Send to Keyboard**.

### Install with a backup in M-Flasher

This is the safer option because you can back up the full flash before you write anything. M-Flasher connects directly to the keyboard's chip over USB.

1. Select your model on the Stage 37 site and download the firmware with your sounds (`.fwsc`). The bank-only `.plb` download is not the firmware file.
2. Connect the keyboard over USB and open **M-Flasher**. Click **DOWNLOAD MODE**. The keyboard restarts in flash mode; nothing is written yet.
3. Click **BACKUP FULL FLASH**. Wait for it to finish and keep the backup somewhere you can find it.
4. The upstream guide recommends installing **m-bootloader** via **FLASH BOOTLOADER**. With it installed, you can return to flash mode by holding **SEQ REC** while powering on if the firmware won't start.
5. Click **FLASH FIRMWARE**, select the Stage 37 `.fwsc` file, then click **REVIEW & FLASH**. Leave the USB cable connected until it finishes.

## Troubleshoot and recover

| Symptom | What to do |
| --- | --- |
| Installation stops at `Entrando no modo de atualização` (Entering update mode) | Check the firmware version in **Install**. If it's V013 or V015, turn the keyboard off and back on, update to V016, then retry the Stage 37 installation. |
| The entire browser freezes at that step on Windows | Close the browser in Task Manager, reopen the site, and retry. The keyboard stays in update mode and waits. The genkigenki help page suggests opening `chrome://flags/#use-winrt-midi-api` in Chrome, setting it to **Enabled**, and restarting the browser to prevent this freeze. |
| Writing stops partway through | If the cable, power, or tab was interrupted, reconnect the keyboard, reopen the site if needed, and select **Install** again. The installer resumes where it stopped. |
| The display shows `SEM TIMBRES: INSTALE PELO SITE` (No sounds: install from the website) | The firmware started but didn't find the sound bank. Reinstall from the site. |
| The keyboard won't start | If m-bootloader is installed, hold **SEQ REC** while powering on to enter flash mode. Restore your backup with **RESTORE FULL FLASH** in M-Flasher. |

To go back to the original firmware, use **RESTORE FULL FLASH** in M-Flasher with your saved backup. Alternatively, use **FLASH FIRMWARE** with the official M-VAVE file for your exact model.

[Source: Stage 37 upstream documentation at commit `27f16e0`](https://raw.githubusercontent.com/williamteclado/stage37/27f16e0d1068f46bb006f01f9b09e8cbff5f85de/docs/index.html)
