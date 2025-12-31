function createLayout() {
  return {
    percentage: 100,
    rect: { x: 0, y: 0, width: 800, height: 600 },
    length: 800,
    orientation: "landscape",
    depth: 0,
    bounds: { lBound: 0, hBound: 600 },
    name: "Single",
    canvas: {
      "width": 800,
      "height": 600
    },
    created_at: Date.now(),
    segments: [
      {
        id: 1,
        name: "S1",
        x: 0,
        y: 0,
        width: 800,
        height: 600,
        color: "hsl(205, 70%, 70%)",
      },
    ],
  };
}

module.exports = { createLayout };
