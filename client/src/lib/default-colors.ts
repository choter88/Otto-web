export interface ColorDefinition {
  id: string;
  label: string;
  hsl: string;
  hex: string;
  order: number;
}

export const DEFAULT_STATUS_COLORS: ColorDefinition[] = [
  {
    id: 'job_created',
    label: 'Job Created',
    hsl: '217 91% 50%',
    hex: '#0B6BCB',
    order: 1
  },
  {
    id: 'ordered',
    label: 'Ordered',
    hsl: '220 25% 45%',
    hex: '#566585',
    order: 2
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    hsl: '25 95% 45%',
    hex: '#E07006',
    order: 3
  },
  {
    id: 'quality_check',
    label: 'Quality Check',
    hsl: '270 55% 48%',
    hex: '#7C37BE',
    order: 4
  },
  {
    id: 'ready_for_pickup',
    label: 'Ready for Pickup',
    hsl: '142 76% 32%',
    hex: '#138D3E',
    order: 5
  },
  {
    id: 'completed',
    label: 'Completed',
    hsl: '250 65% 50%',
    hex: '#5038CC',
    order: 6
  },
  {
    id: 'cancelled',
    label: 'Cancelled',
    hsl: '0 72% 48%',
    hex: '#D32F2F',
    order: 7
  }
];

export const DEFAULT_JOB_TYPE_COLORS: ColorDefinition[] = [
  {
    id: 'contacts',
    label: 'Contacts',
    hsl: '200 70% 40%',
    hex: '#1F7EA6',
    order: 1
  },
  {
    id: 'glasses',
    label: 'Glasses',
    hsl: '215 80% 45%',
    hex: '#1766CC',
    order: 2
  },
  {
    id: 'sunglasses',
    label: 'Sunglasses',
    hsl: '30 85% 42%',
    hex: '#C76B0A',
    order: 3
  },
  {
    id: 'prescription',
    label: 'Prescription',
    hsl: '285 50% 45%',
    hex: '#8E3AAC',
    order: 4
  }
];

export const DEFAULT_DESTINATION_COLORS: ColorDefinition[] = [
  {
    id: 'vision_lab',
    label: 'Vision Lab',
    hsl: '220 65% 45%',
    hex: '#2952BD',
    order: 1
  },
  {
    id: 'eyetech_labs',
    label: 'EyeTech Labs',
    hsl: '160 60% 35%',
    hex: '#238F6E',
    order: 2
  },
  {
    id: 'premium_optics',
    label: 'Premium Optics',
    hsl: '35 80% 40%',
    hex: '#B87A14',
    order: 3
  }
];

export const HIGH_CONTRAST_PALETTE = [
  { hex: '#2952BD', hsl: '220 65% 45%' },
  { hex: '#238F6E', hsl: '160 60% 35%' },
  { hex: '#B87A14', hsl: '35 80% 40%' },
  { hex: '#D32F2F', hsl: '0 72% 48%' },
  { hex: '#7C37BE', hsl: '270 55% 48%' },
  { hex: '#1F7EA6', hsl: '200 70% 40%' },
  { hex: '#C76B0A', hsl: '30 85% 42%' },
  { hex: '#5038CC', hsl: '250 65% 50%' },
  { hex: '#0B6BCB', hsl: '217 91% 50%' },
  { hex: '#8E3AAC', hsl: '285 50% 45%' },
  { hex: '#138D3E', hsl: '142 76% 32%' },
  { hex: '#A63D82', hsl: '320 47% 45%' },
  { hex: '#566585', hsl: '220 25% 45%' },
  { hex: '#B05C1A', hsl: '25 75% 40%' },
  { hex: '#3D7CA6', hsl: '205 47% 45%' },
];

export function getNextAvailableColor(usedHexColors: string[]): { hex: string; hsl: string } {
  const usedSet = new Set(usedHexColors.map(c => c.toUpperCase()));
  for (const color of HIGH_CONTRAST_PALETTE) {
    if (!usedSet.has(color.hex.toUpperCase())) {
      return color;
    }
  }
  return HIGH_CONTRAST_PALETTE[0];
}

export function getDefaultStatusColor(statusId: string): ColorDefinition | undefined {
  return DEFAULT_STATUS_COLORS.find(c => c.id === statusId);
}

export function getDefaultJobTypeColor(typeId: string): ColorDefinition | undefined {
  return DEFAULT_JOB_TYPE_COLORS.find(c => c.id === typeId);
}

export function getDefaultDestinationColor(destinationLabel: string): ColorDefinition | undefined {
  return DEFAULT_DESTINATION_COLORS.find(c => c.label === destinationLabel);
}

export function hexToHSL(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return '0 0% 50%';

  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }

  h = Math.round(h * 360);
  s = Math.round(s * 100);
  l = Math.round(l * 100);

  return `${h} ${s}% ${l}%`;
}

export function getColorForBadge(color: string): { background: string; text: string } {
  if (color.includes('%')) {
    return {
      background: `hsl(${color} / 0.15)`,
      text: `hsl(${color})`
    };
  }
  
  const hsl = hexToHSL(color);
  return {
    background: `hsl(${hsl} / 0.15)`,
    text: `hsl(${hsl})`
  };
}
