# Apple's official product bezels (developer.apple.com/design/resources, downloaded 5 Dec 2026)

Oliver's rule: every device picture (App Store, website, guide, promo) uses these official frames, never a drawn one.
Each frame's screen hole is exactly the device's screenshot size, so a simulator capture drops straight in:

| file | screenshot size |
|---|---|
| iphone-17-pro-max-cosmic-orange.png | 1320 x 2868 (App Store 6.9") |
| iphone-17-pro-cosmic-orange.png / -deep-blue.png | 1206 x 2622 |
| iphone-duo-closed-portrait.png | 1398 x 2034 |
| iphone-duo-open-portrait.png | 2007 x 2853 |
| ipad-pro-m5-portrait.png | 2064 x 2752 |
| macbook-pro-m5-silver.png | 3456 x 2234 |
| watch-ultra-4-natural-orange.png / -tan.png | 422 x 514 (49 mm) |

`python3 -c "from bezel import compose; ..."`: `compose(frame_png, PIL.Image(screenshot))` returns the framed RGBA image.
All other colours and landscape versions are in Oliver's Documents/Claude/apple-bezels (Duo) and the original .dmg files in his Downloads.
