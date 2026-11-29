# GitHub About

## Description

A soft Windows desktop controller for scrcpy 5.0.1 — multi-device mirroring, detachable device windows, themes, per-device control bars, a built-in scrcpy/adb console, and an optional external keyboard-key plugin. Built with Electron, React and WebCodecs. By NIL.

## Topics

`scrcpy` `android` `screen-mirroring` `electron` `react` `typescript` `webcodecs` `windows` `adb` `desktop-app` `plugin` `keyboard`

## About

Scrcpy-GUI is a Windows desktop front end for scrcpy. It keeps scrcpy's low-latency local mirroring and adds a friendlier workflow: every device gets its own video page and control bar, any device can be popped out into a separate window, and the interface follows the system theme with five accent colours. Settings, window position and command history are remembered. A built-in command console exposes the underlying scrcpy and adb commands with hints and output.

An optional external Tap Keyboard plugin adds semi-transparent floating keys over the mirrored screen. Clicking a key sends the matching Android keyboard key; holding it keeps the key down. Quick add captures the next physical keyboard key, then the key can be dragged into position, resized, and confirmed. Keys are saved in independent schemes and automatically restored for the same phone across USB and Wi-Fi; an optional physical-keyboard bridge maps configured keys while the device page is focused. The plugin runs entirely on the PC and only sends key events, so it adds no workload on the device. The app runs normally when no plugin folder is installed.

The app talks to scrcpy-server directly in the main process and decodes H.264/H.265 with WebCodecs in the renderer, so the video can be embedded naturally in the React UI. It does not wrap or embed the original scrcpy SDL window.

Licensed under MIT. scrcpy itself is Apache-2.0 by Genymobile.
