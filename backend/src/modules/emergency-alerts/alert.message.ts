// Writes the words of an emergency alert (US-AN-003).

export interface AlertDetails {
  name: string;
  type: string;
  severity: string;
  latitude: number;
  longitude: number;
}

// Based on the "Disaster Safety Education" booklet, 2011,
// by the Ministry of Education and the National Institute of Education, Sri Lanka.
// The first matching word in the disaster type decides which advice is used.
const SAFETY_ADVICE: { word: string; advice: string }[] = [
  {
    word: 'flood',
    advice: 'Go to a safe shelter. Turn off electricity and gas. Keep out of flood water.',
  },
  {
    word: 'landslide',
    advice: 'Leave now without packing. Move uphill, not towards the valley.',
  },
  {
    word: 'cyclone',
    advice: 'Stay inside, away from doors and windows. Unplug electrical items.',
  },
  {
    word: 'storm',
    advice: 'Stay inside, away from doors and windows. Unplug electrical items.',
  },
  {
    word: 'lightning',
    advice: 'Go inside a building or car. Keep away from tall trees, water and metal.',
  },
  {
    word: 'tsunami',
    advice: 'Go to high ground or a high floor of a concrete building. Stay away from the shore.',
  },
  {
    word: 'earthquake',
    advice: 'Get under a strong table, protect your head and hold on until the shaking stops.',
  },
  {
    word: 'fire',
    advice: 'Get out and stay out. Stay low under smoke. Use the stairs, not the lift.',
  },
];

const GENERAL_ADVICE = 'Keep away from the area and follow official instructions.';

// 117 is the 24-hour hotline of the Disaster Management Centre.
const HOTLINE = 'For help, call 117.';

function getSafetyAdvice(type: string): string {
  const match = SAFETY_ADVICE.find(({ word }) => type.toLowerCase().includes(word));
  return match?.advice ?? GENERAL_ADVICE;
}

// The alert must have the type, severity, location and safety advice.
export function buildAlertMessage(disaster: AlertDetails): string {
  // 4 decimal places is about 11 meters, which is close enough for a warning.
  const place = `${disaster.latitude.toFixed(4)}, ${disaster.longitude.toFixed(4)}`;
  return [
    `${disaster.type} alert (${disaster.severity}): ${disaster.name}.`,
    `Location: ${place}.`,
    `Safety: ${getSafetyAdvice(disaster.type)}`,
    HOTLINE,
  ].join(' ');
}
