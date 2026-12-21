# Flutter Inlay

Cut an SVG once and turn it into another silhouette or a word using only translation and rotation.

[Open the editor](https://dbwls99706.github.io/flutter-inlay/) · [Download the standalone HTML](https://raw.githubusercontent.com/dbwls99706/flutter-inlay/main/docs/index.html) · [Contributing](CONTRIBUTING.md)

The editor runs locally in a browser. It uses Rattle compiled to WebAssembly for shape matching. Uploaded files stay on your device.

Drag in two SVG files or type a new target under **다음 모양 → 글자**. Choose **내보내기** to save an animated SVG, a single frame or an interactive HTML widget.

The automatic mode fits equal-area polygonal outlines. Curves and fonts are approximated during extraction. Detailed targets can require hundreds of pieces.
