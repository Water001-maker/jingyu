"""Finder layout for dmgbuild. Only the app and the Applications link are visible."""
import os

app = defines["app"]
name = os.path.basename(app)
files = [app]
symlinks = {"Applications": "/Applications"}
icon = os.path.join(app, "Contents", "Resources", "Whale.icns")
background = defines["background"]
window_rect = ((180, 150), (620, 376))
icon_locations = {name: (148, 178), "Applications": (472, 178)}
icon_size = 106
text_size = 14
