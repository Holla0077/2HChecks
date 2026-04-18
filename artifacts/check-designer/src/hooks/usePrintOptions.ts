import { useState } from 'react';

export type PrintMode = 'blank' | 'background';
export type BackgroundColor = '#E8F4FD' | '#FFF8E1' | '#E8F5E9';

export const backgroundColors: { name: string; hex: BackgroundColor }[] = [
  { name: 'Light Blue', hex: '#E8F4FD' },
  { name: 'Light Yellow', hex: '#FFF8E1' },
  { name: 'Light Green', hex: '#E8F5E9' },
];

export function usePrintOptions() {
  const [printMode, setPrintMode] = useState<PrintMode>('blank');
  const [backgroundColor, setBackgroundColor] = useState<BackgroundColor>('#E8F4FD');

  return {
    printMode,
    setPrintMode,
    backgroundColor,
    setBackgroundColor,
    backgroundColors,
  };
}