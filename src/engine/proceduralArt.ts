import { GalleryArtwork } from '../types/ascii';

function fillBlack(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#060606';
  ctx.fillRect(0, 0, w, h);
}

export const GALLERY_ARTWORKS: GalleryArtwork[] = [
  {
    id: 'orbital-sphere',
    title: 'Orbital Sphere No. 1',
    category: 'Raymarching Study',
    year: '2026',
    description: 'Lambertian shaded sphere suspended above an atmospheric rim with soft specular falloff.',
    aspectRatio: 1,
    suggestedSettings: {
      width: 100,
      charsetId: 'classic',
      contrast: 15,
      dithering: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      fillBlack(ctx, w, h);

      // Subtle background horizon glow
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.65, w * 0.05, w * 0.5, h * 0.65, w * 0.55);
      bg.addColorStop(0, '#3a3a3a');
      bg.addColorStop(1, '#050505');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Ground shadow
      ctx.save();
      ctx.translate(w * 0.5, h * 0.84);
      ctx.scale(1, 0.25);
      const shadow = ctx.createRadialGradient(0, 0, 10, 0, 0, w * 0.34);
      shadow.addColorStop(0, 'rgba(0,0,0,0.95)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Shaded Sphere
      const cx = w * 0.5;
      const cy = h * 0.46;
      const r = Math.min(w, h) * 0.32;
      const sphere = ctx.createRadialGradient(
        cx - r * 0.38,
        cy - r * 0.38,
        r * 0.04,
        cx,
        cy,
        r
      );
      sphere.addColorStop(0, '#ffffff');
      sphere.addColorStop(0.28, '#cfcfcf');
      sphere.addColorStop(0.65, '#4c4c4c');
      sphere.addColorStop(0.92, '#141414');
      sphere.addColorStop(1, '#2a2a2a'); // faint rim light
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle orbital ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.scale(1, 0.28);
      ctx.strokeStyle = 'rgba(240, 240, 240, 0.72)';
      ctx.lineWidth = Math.max(3, w * 0.012);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.38, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    },
  },
  {
    id: 'alpine-ridges',
    title: 'Alpine Ridges',
    category: 'Procedural Terrain',
    year: '2026',
    description: 'Layered mountain silhouettes receding through atmospheric mist beneath a pale moon.',
    aspectRatio: 4 / 3,
    suggestedSettings: {
      width: 130,
      charsetId: 'detailed',
      contrast: 20,
      dithering: true,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0a0a0a');
      sky.addColorStop(0.65, '#3b3b3b');
      sky.addColorStop(1, '#101010');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Moon
      const moonGrad = ctx.createRadialGradient(w * 0.76, h * 0.24, 2, w * 0.76, h * 0.24, w * 0.14);
      moonGrad.addColorStop(0, '#ffffff');
      moonGrad.addColorStop(0.45, '#e8e8e8');
      moonGrad.addColorStop(0.47, 'rgba(200,200,200,0.22)');
      moonGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(w * 0.76, h * 0.24, w * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // 5 mountain ridge layers
      const layers = [
        { base: 0.48, amp: 0.14, freq: 0.008, phase: 0.7, shade: '#b5b5b5' },
        { base: 0.56, amp: 0.13, freq: 0.011, phase: 2.1, shade: '#878787' },
        { base: 0.65, amp: 0.12, freq: 0.014, phase: 4.2, shade: '#595959' },
        { base: 0.75, amp: 0.10, freq: 0.018, phase: 1.4, shade: '#2f2f2f' },
        { base: 0.86, amp: 0.07, freq: 0.022, phase: 3.3, shade: '#121212' },
      ];

      layers.forEach((layer) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 4) {
          const n =
            Math.sin(x * layer.freq + layer.phase) * 0.55 +
            Math.sin(x * layer.freq * 2.3 + layer.phase * 1.7) * 0.3 +
            Math.cos(x * layer.freq * 4.7 + layer.phase) * 0.15;
          const y = h * layer.base - Math.abs(n) * h * layer.amp;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = layer.shade;
        ctx.fill();
      });
    },
  },
  {
    id: 'harmonic-waves',
    title: 'Harmonic Interference',
    category: 'Wave Field',
    year: '2026',
    description: 'Dual point-source interference ribbons forming standing monochrome crests.',
    aspectRatio: 4 / 3,
    suggestedSettings: {
      width: 120,
      charsetId: 'classic',
      contrast: 30,
      dithering: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(w, h);
      const data = img.data;

      const s1x = w * 0.33;
      const s1y = h * 0.45;
      const s2x = w * 0.67;
      const s2y = h * 0.55;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d1 = Math.hypot(x - s1x, y - s1y);
          const d2 = Math.hypot(x - s2x, y - s2y);
          const wave = (Math.sin(d1 * 0.14) + Math.sin(d2 * 0.14)) * 0.5;
          const falloff = Math.exp(-Math.hypot(x - w * 0.5, y - h * 0.5) / (w * 0.65));
          const v = Math.round(Math.max(0, Math.min(255, (wave * 0.5 + 0.5) * 255 * (0.25 + 0.75 * falloff))));
          const idx = (y * w + x) * 4;
          data[idx] = v;
          data[idx + 1] = v;
          data[idx + 2] = v;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
  },
  {
    id: 'portrait-silhouette',
    title: 'Chiaroscuro Profile',
    category: 'Figure Study',
    year: '2026',
    description: 'High-contrast studio profile carved by a single dramatic side backlight.',
    aspectRatio: 3 / 4,
    suggestedSettings: {
      width: 100,
      charsetId: 'detailed',
      contrast: 35,
      dithering: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      fillBlack(ctx, w, h);

      // Dramatic key backlight on right side
      const rim = ctx.createRadialGradient(w * 0.68, h * 0.42, w * 0.05, w * 0.52, h * 0.45, w * 0.75);
      rim.addColorStop(0, '#f2f2f2');
      rim.addColorStop(0.4, '#5a5a5a');
      rim.addColorStop(0.85, '#0c0c0c');
      rim.addColorStop(1, '#050505');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, w, h);

      // Sculptural head & shoulders silhouette
      ctx.save();
      const bodyGrad = ctx.createLinearGradient(w * 0.25, h * 0.2, w * 0.72, h * 0.8);
      bodyGrad.addColorStop(0, '#080808');
      bodyGrad.addColorStop(0.75, '#191919');
      bodyGrad.addColorStop(0.95, '#d8d8d8');
      bodyGrad.addColorStop(1, '#ffffff');

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      // Shoulders
      ctx.moveTo(w * 0.14, h);
      ctx.quadraticCurveTo(w * 0.2, h * 0.72, w * 0.39, h * 0.67);
      // Neck back
      ctx.lineTo(w * 0.4, h * 0.56);
      // Back of head
      ctx.bezierCurveTo(w * 0.28, h * 0.48, w * 0.28, h * 0.23, w * 0.48, h * 0.2);
      // Forehead
      ctx.bezierCurveTo(w * 0.62, h * 0.2, w * 0.65, h * 0.3, w * 0.66, h * 0.35);
      // Nose bridge + tip
      ctx.lineTo(w * 0.71, h * 0.42);
      ctx.lineTo(w * 0.65, h * 0.44);
      // Lips + chin
      ctx.lineTo(w * 0.66, h * 0.47);
      ctx.lineTo(w * 0.64, h * 0.51);
      ctx.quadraticCurveTo(w * 0.63, h * 0.56, w * 0.56, h * 0.57);
      // Front neck + shoulder
      ctx.lineTo(w * 0.58, h * 0.68);
      ctx.quadraticCurveTo(w * 0.78, h * 0.74, w * 0.86, h);
      ctx.closePath();
      ctx.fill();

      // Soft cheek highlight
      const cheek = ctx.createRadialGradient(w * 0.59, h * 0.42, 2, w * 0.57, h * 0.43, w * 0.13);
      cheek.addColorStop(0, 'rgba(255,255,255,0.65)');
      cheek.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cheek;
      ctx.fill();
      ctx.restore();
    },
  },
  {
    id: 'torus-knot',
    title: 'Toroidal Ribbon',
    category: 'Parametric Form',
    year: '2026',
    description: 'Depth-shaded parametric torus knot winding across 3D space.',
    aspectRatio: 1,
    suggestedSettings: {
      width: 105,
      charsetId: 'blocks',
      contrast: 20,
      dithering: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      fillBlack(ctx, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = Math.min(w, h) * 0.145;
      const steps = 600;
      const points: Array<{ x: number; y: number; z: number }> = [];

      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const x = (Math.sin(t) + 2 * Math.sin(2 * t)) * scale;
        const y = (Math.cos(t) - 2 * Math.cos(2 * t)) * scale;
        const z = -Math.sin(3 * t);
        points.push({ x: cx + x, y: cy + y, z });
      }

      // Draw painter's order back-to-front
      points.sort((a, b) => a.z - b.z);
      for (const p of points) {
        const depth = (p.z + 1) * 0.5; // 0 far, 1 near
        const radius = w * (0.025 + depth * 0.032);
        const lum = Math.round(35 + depth * 220);
        const grad = ctx.createRadialGradient(
          p.x - radius * 0.3,
          p.y - radius * 0.3,
          radius * 0.1,
          p.x,
          p.y,
          radius
        );
        grad.addColorStop(0, `rgb(${Math.min(255, lum + 35)},${Math.min(255, lum + 35)},${Math.min(255, lum + 35)})`);
        grad.addColorStop(1, `rgb(${Math.max(10, lum - 60)},${Math.max(10, lum - 60)},${Math.max(10, lum - 60)})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  {
    id: 'brutalist-monolith',
    title: 'Brutalist Monolith',
    category: 'Architectural Geometry',
    year: '2026',
    description: 'Sunlit concrete planes casting sharp isometric shadows across a courtyard.',
    aspectRatio: 4 / 3,
    suggestedSettings: {
      width: 120,
      charsetId: 'classic',
      contrast: 25,
      edgeDetection: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      // Sky gradient
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, '#191919');
      sky.addColorStop(1, '#585858');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Ground plane
      ctx.fillStyle = '#252525';
      ctx.fillRect(0, h * 0.68, w, h * 0.32);

      // Cast shadow on ground
      ctx.fillStyle = '#080808';
      ctx.beginPath();
      ctx.moveTo(w * 0.32, h * 0.72);
      ctx.lineTo(w * 0.88, h * 0.88);
      ctx.lineTo(w * 0.56, h * 0.94);
      ctx.lineTo(w * 0.24, h * 0.74);
      ctx.closePath();
      ctx.fill();

      // Main slab sunlit face
      const lit = ctx.createLinearGradient(w * 0.25, h * 0.14, w * 0.45, h * 0.74);
      lit.addColorStop(0, '#ffffff');
      lit.addColorStop(1, '#bcbcbc');
      ctx.fillStyle = lit;
      ctx.beginPath();
      ctx.moveTo(w * 0.25, h * 0.14);
      ctx.lineTo(w * 0.46, h * 0.19);
      ctx.lineTo(w * 0.46, h * 0.76);
      ctx.lineTo(w * 0.25, h * 0.72);
      ctx.closePath();
      ctx.fill();

      // Dark side plane
      ctx.fillStyle = '#2e2e2e';
      ctx.beginPath();
      ctx.moveTo(w * 0.46, h * 0.19);
      ctx.lineTo(w * 0.6, h * 0.25);
      ctx.lineTo(w * 0.6, h * 0.71);
      ctx.lineTo(w * 0.46, h * 0.76);
      ctx.closePath();
      ctx.fill();

      // Secondary horizontal cantilever
      ctx.fillStyle = '#e5e5e5';
      ctx.fillRect(w * 0.38, h * 0.42, w * 0.34, h * 0.08);
      ctx.fillStyle = '#121212';
      ctx.fillRect(w * 0.46, h * 0.5, w * 0.26, h * 0.03);
    },
  },
  {
    id: 'spiral-galaxy',
    title: 'Logarithmic Nebula',
    category: 'Particle Field',
    year: '2026',
    description: 'Deterministic starfield condensed along two counter-rotating spiral arms.',
    aspectRatio: 1,
    suggestedSettings: {
      width: 110,
      charsetId: 'dots',
      contrast: 20,
      dithering: true,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      fillBlack(ctx, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;

      // Core glow
      const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.35);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.2, 'rgba(220,220,220,0.7)');
      core.addColorStop(0.55, 'rgba(90,90,90,0.2)');
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      // Deterministic PRNG for stars
      let seed = 4219;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let i = 0; i < 1600; i++) {
        const arm = i % 2;
        const t = Math.pow(rand(), 0.8) * 3.8;
        const spread = (rand() - 0.5) * (0.35 + t * 0.16);
        const angle = t * 1.45 + arm * Math.PI + spread;
        const radius = (t / 3.8) * w * 0.44;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius * 0.78;
        const size = rand() > 0.85 ? 2.6 : 1.4;
        const alpha = Math.max(0.15, 1 - t / 4.2);
        ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
        ctx.fillRect(x, y, size, size);
      }
    },
  },
  {
    id: 'radial-lattice',
    title: 'Kinetic Lattice',
    category: 'Optical Grid',
    year: '2026',
    description: 'Concentric perspective rings warped by a central gravitational lens.',
    aspectRatio: 4 / 3,
    suggestedSettings: {
      width: 120,
      charsetId: 'binary',
      contrast: 40,
      dithering: false,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      fillBlack(ctx, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      ctx.strokeStyle = '#e5e5e5';

      for (let r = 18; r < w * 0.65; r += 22) {
        ctx.lineWidth = Math.max(1.5, (1 - r / (w * 0.65)) * 7);
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.72, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let a = 0; a < Math.PI * 2; a += Math.PI / 10) {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 14);
        ctx.lineTo(cx + Math.cos(a) * w * 0.6, cy + Math.sin(a) * h * 0.6);
        ctx.stroke();
      }

      const centerVoid = ctx.createRadialGradient(cx, cy, 4, cx, cy, w * 0.11);
      centerVoid.addColorStop(0, '#000000');
      centerVoid.addColorStop(0.75, '#050505');
      centerVoid.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = centerVoid;
      ctx.beginPath();
      ctx.arc(cx, cy, w * 0.11, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'dune-contours',
    title: 'Topographic Dunes',
    category: 'Contour Relief',
    year: '2026',
    description: 'Sweeping wind-carved sand ridges lit from a low oblique sun.',
    aspectRatio: 4 / 3,
    suggestedSettings: {
      width: 130,
      charsetId: 'classic',
      contrast: 15,
      edgeDetection: true,
    },
    renderSource: (canvas, w, h) => {
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(w, h);
      const data = img.data;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const nx = x / w;
          const ny = y / h;
          const elevation =
            Math.sin(nx * 5.2 + Math.cos(ny * 3.1) * 1.4) * 0.5 +
            Math.sin(ny * 7.5 - nx * 2.2) * 0.3 +
            Math.cos((nx + ny) * 9.0) * 0.2;
          // Quantized + smooth shading for strong ridges
          const slope = Math.cos(nx * 5.2 + Math.cos(ny * 3.1) * 1.4);
          const contour = Math.abs((elevation * 4) % 1) < 0.08 ? 0.25 : 0;
          const lum = Math.max(0, Math.min(255, Math.round((slope * 0.42 + 0.52 - contour) * 255)));
          const idx = (y * w + x) * 4;
          data[idx] = lum;
          data[idx + 1] = lum;
          data[idx + 2] = lum;
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    },
  },
];
