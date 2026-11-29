# GitHub About

## Description

A soft Windows desktop controller for scrcpy 5.0.1 — multi-device mirroring, detachable device windows, themes, per-device control bars, and a built-in scrcpy/adb console. Built with Electron, React and WebCodecs. By NIL.

## Topics

`scrcpy` `android` `screen-mirroring` `electron` `react` `typescript` `webcodecs` `windows` `adb` `desktop-app`

## About

Scrcpy-GUI is a Windows desktop front end for scrcpy. It keeps scrcpy's low-latency local mirroring and adds a friendlier workflow: every device gets its own video page and control bar, any device can be popped out into a separate window, and the interface follows the system theme with five accent colours. Settings, window position and command history are remembered. A built-in command console exposes the underlying scrcpy and adb commands with hints and output.

The app talks to scrcpy-server directly in the main process and decodes H.264/H.265 with WebCodecs in the renderer, so the video can be embedded naturally in the React UI. It does not wrap or embed the original scrcpy SDL window.

Licensed under MIT. scrcpy itself is Apache-2.0 by Genymobile.
