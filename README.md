# Apex Circuit

Apex Circuit is an unofficial, single-player Formula-style racing game. You start 10th among 20 cars from 10 teams. The other 19 drivers are computer-controlled. The portraits of Lewis Hamilton, Max Verstappen, Lando Norris and Kimi Antonelli are AI-generated illustrations. The other drivers use their three-letter codes. The featured badges, liveries and helmets are artistic interpretations.

## Play

[Download the offline game](apex-offline.zip) and extract the ZIP. Open **Apex Circuit.html** in a current WebGL 2 browser. It is self-contained and works offline. To run the editable version, clone this repository or extract the source ZIP. From the folder containing **index.html**, run `python -m http.server 8000 --bind 127.0.0.1` and open [the local game](http://127.0.0.1:8000/). Serving the source over HTTP lets WebGL read the landscape texture.

Select one of the four featured drivers or open the list below the portraits to choose any of the 20. Choose a circuit and AI level, then press **Start Race**. Accelerate when the five red lights go out. Finish three laps to reveal the podium, champagne spray and the complete classification. The game simulates the remaining drivers to the finish after you cross the line.

Press **C** once from chase view for the elevated cockpit. The central halo support is hidden in this view so you can see the corner exit. Brake before turning in. With steering assist on, the dash warns when you approach a corner too fast. Watch the distance boards and chevrons. For a slide, tap Space while steering and release it to recover grip. Running wide over the kerb costs little speed. Further out, grip falls progressively. Ease back over the white line to regain traction.

At speed, follow closely behind another car until **SLIPSTREAM** appears. Pull out to pass before you reach its rear wing. An amber arrow on either side means another car is alongside. Live timing shows the five positions around you and the time since the leader passed the same point on track. Use **Controls** to turn off steering assist or adjust graphics quality.

The **Boost** button is a simplified version of the [2026 electric deployment system](https://www.formula1.com/en/latest/article/2026-regulations-explained-all-you-necessitate-to-know-about-f1s-new-power-units.14jfv7a36905uDJDdNyfQd). Hold B, Shift or the on-screen button while accelerating on the circuit. A full charge lasts eight seconds. Release the throttle to recharge, or brake for faster recovery. The gauge turns green while energy is being recovered. The in-game mute button controls the engine and the synthesized stereo crowd.

## Controls

| Action | Key |
| --- | --- |
| Accelerate | W or ↑ |
| Brake and hold to reverse | S or ↓ |
| Steer | A and D or ← and → |
| Handbrake | Space |
| Electric boost | Hold B or Shift with throttle |
| Change camera | C |
| Pause | Esc |
| Restart | R |
| Recover to the centre of the circuit | Backspace |

The camera button cycles through chase, cockpit and trackside views. The paddock adds a car inspection view. Mobile steering buttons are on the left. Accelerator, brake and handbrake buttons are on the right.

## Source files

- **index.html** and **style.css** contain the interface and responsive layout.
- **core.js** handles track sampling, car dynamics, collisions, AI and timing.
- **graphics.js** contains the WebGL 2 renderer, shadows and procedural scenery and models.
- **branding.js** holds the local team badge artwork.
- **driver-portraits.jpg** holds the four featured portraits.
- **horizon.jpg** is the AI-generated mountain panorama used for scenery and reflections.
- **game.js** connects the simulation to the HUD, inputs, cameras and audio.

The featured team and driver pairings follow the [2026 Formula 1 driver line-up](https://www.formula1.com/en/latest/article/2026-line-ups-confirmed-in-full-who-is-on-the-grid-for-next-season.3TyLfOUjOwpBKOp3KX1PiS).


## Phone controls

Rotate your phone sideways for a wider view. Hold GAS with your right thumb and slide between the arrows with your left. You can also slide from GAS to BRAKE. Hold BRAKE at rest to reverse. Tap AUTO to toggle automatic acceleration. Braking or drifting overrides AUTO until you release the button. Hold BOOST for extra acceleration or tap DRIFT while steering. Tap the camera button to switch views.

For offline play, transfer the extracted Apex Circuit.html to a device with a WebGL 2 browser that supports local HTML and JavaScript. A file preview may not run the game.
