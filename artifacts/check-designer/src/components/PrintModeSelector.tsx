import React from 'react';
import { PrintMode, BackgroundColor } from '../hooks/usePrintOptions';

interface Props {
  printMode: PrintMode;
  setPrintMode: (mode: PrintMode) => void;
  backgroundColor: BackgroundColor;
  setBackgroundColor: (color: BackgroundColor) => void;
  backgroundColors: { name: string; hex: BackgroundColor }[];
}

export const PrintModeSelector: React.FC<Props> = ({
  printMode,
  setPrintMode,
  backgroundColor,
  setBackgroundColor,
  backgroundColors,
}) => {
  return (
    <div className="print-mode-selector">
      <h3>Print Options</h3>
      
      <div className="mode-options">
        <label>
          <input
            type="radio"
            value="blank"
            checked={printMode === 'blank'}
            onChange={() => setPrintMode('blank')}
          />
          Print Blank on Check Paper
          <small> (no background, for pre-printed stock)</small>
        </label>
        
        
        <label>
          <input
            type="radio"
            value="background"
            checked={printMode === 'background'}
            onChange={() => setPrintMode('background')}
          />
          Print with Background
          <small> (colored background for plain paper / mobile deposit)</small>
        </label>
      </div>

      {printMode === 'background' && (
        <div className="color-options">
          <p>Select background color:</p>
          {backgroundColors.map((color) => (
            <label key={color.hex} style={{ marginRight: '1rem' }}>
              <input
                type="radio"
                name="bgColor"
                value={color.hex}
                checked={backgroundColor === color.hex}
                onChange={() => setBackgroundColor(color.hex)}
              />
              <span
                style={{
                  display: 'inline-block',
                  width: '20px',
                  height: '20px',
                  backgroundColor: color.hex,
                  border: '1px solid #ccc',
                  marginLeft: '4px',
                  verticalAlign: 'middle',
                }}
              />{' '}
              {color.name}
            </label>
          ))}
        </div>
      )}
    </div>
  );
};