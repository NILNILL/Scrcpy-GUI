# GitHub About

## Description

A soft Windows desktop controller for scrcpy 5.0.1 — multi-device mirroring, detachable device windows, themes, per-device control bars, a built-in scrcpy/adb console, and an optional external keyboard-key plugin. Built with Electron, React and WebCodecs. By NIL.

## Topics

`scrcpy` `android` `screen-mirroring` `electron` `react` `typescript` `webcodecs` `windows` `adb` `desktop-app` `plugin` `keyboard`

## About

Scrcpy-GUI is a Windows desktop front end for scrcpy. It keeps scrcpy's low-latency local mirroring and adds a friendlier workflow: every device gets its own video page and control bar, any device can be popped out into a separate window, and the interface follows the system theme with five accent colours. Settings, window position and command history are remembered. A built-in command console exposes the underlying scrcpy and adb commands with hints and output.

An optional external Tap Keyboard plugin (1.0.0) adds semi-transparent floating keys over the mirrored screen. Each key maps a physical keyboard key to a screen position and sends a touch down/up there, so a short press is a tap and holding is a long press; simultaneous mapped keys use separate pointer IDs for multi-touch. Quick add captures a key, and a persistent edit mode allows adding, dragging, resizing and changing opacity of all keys until they are saved. Portrait and landscape layouts are stored separately, and the main and detached windows resize automatically when the phone rotates. A scheme can be exported as a JSON file with normalized positions and imported on another device. The plugin is an external folder, loaded by injection; it is not embedded in `app.asar`, so deleting it leaves the app fully functional and removes the enable switch.

The app talks to scrcpy-server directly in the main process and decodes H.264/H.265 with WebCodecs in the renderer, so the video can be embedded naturally in the React UI. It does not wrap or embed the original scrcpy SDL window.

Licensed under MIT. scrcpy itself is Apache-2.0 by Genymobile.
