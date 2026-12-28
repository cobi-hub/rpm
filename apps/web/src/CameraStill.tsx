/** A drawn stand-in for a camera still. Always marked as a sample, so it can't pass for evidence. */
export function CameraStill({ camera, stamp }: { camera: number; stamp: string }) {
  const flip = camera % 2 === 0;
  const people = [[92, 74, 1], [150, 66, 0.8], [204, 84, 1.15]].slice(0, 2 + (camera % 2));
  return (
    <svg className="camstill" viewBox="0 0 320 180" role="img" aria-label={`Sample still from camera ${camera}`}>
      <g transform={flip ? "matrix(-1 0 0 1 320 0)" : undefined}>
        <path d="M0 0h320v70L190 48 0 92z" fill="#26282b" />
        <path d="M0 92 190 48l130 22v110H0z" fill="#3a3d41" />
        <path d="M0 128 212 70l44 12L40 180H0z" fill="#54585d" />
        <path d="M40 180 256 82v16L76 180z" fill="#2c2e31" />
        {people.map(([x, y, k], i) => <g key={i} transform={`translate(${x} ${y}) scale(${k})`} fill="#8b9096"><circle r="8" cy="-10" /><path d="M-13 30V10a13 12 0 0 1 26 0v20z" /></g>)}
      </g>
      <text x="12" y="22" fill="#fff" fontSize="12" fontWeight="600">CAM {camera}</text>
      <text x="308" y="22" fill="#fff" fontSize="12" textAnchor="end">{stamp}</text>
      <text x="160" y="164" fill="#fff" fontSize="22" fontWeight="700" letterSpacing="6" textAnchor="middle" opacity=".9">SAMPLE</text>
    </svg>
  );
}
