import React, { useState, useEffect, useId } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { generateMicrLine } from '@/lib/micrGenerator';

// Mapping from user-friendly letters to Unicode MICR symbols
const LETTER_TO_SYMBOL: Record<string, string> = {
  'C': '⑆', // Transit
  'D': '⑉', // On-Us
  'B': '⑈', // Amount
  'A': '⑇', // Dash
};

const SYMBOL_TO_LETTER: Record<string, string> = {
  '⑆': 'C',
  '⑉': 'D',
  '⑈': 'B',
  '⑇': 'A',
};

// Convert a string with letters (C, D, B, A) to Unicode symbols
function lettersToSymbols(str: string): string {
  return str
    .replace(/C/g, '⑆')
    .replace(/D/g, '⑉')
    .replace(/B/g, '⑈')
    .replace(/A/g, '⑇');
}

// Convert Unicode symbols back to letters for editing
function symbolsToLetters(str: string): string {
  return str
    .replace(/⑆/g, 'C')
    .replace(/⑉/g, 'D')
    .replace(/⑈/g, 'B')
    .replace(/⑇/g, 'A');
}

interface SimpleMicrEditorProps {
  routingNumber: string;
  accountNumber: string;
  checkNumber: number;
  checkType: 'personal' | 'business' | 'cashier';
  onCustomFormatChange: (format: string | null) => void;
  initialPadding?: number;   // NEW: default padding (4 for personal, 9 for business)
}

export function SimpleMicrEditor({
  routingNumber,
  accountNumber,
  checkNumber,
  checkType,
  onCustomFormatChange,
  initialPadding = 4,
}: SimpleMicrEditorProps) {
  const [checkNumberPadding, setCheckNumberPadding] = useState(initialPadding);
  const micrToggle = useId();
  const [useCustomFormat, setUseCustomFormat] = useState(false);
  const [customFormatLetters, setCustomFormatLetters] = useState('');
  

  // Generate the default format with Unicode symbols (standard sequence)
  const defaultFormatSymbols = React.useMemo(() => {
    const routing = routingNumber.replace(/\D/g, '').slice(0, 9);
    const account = accountNumber.replace(/\D/g, '').slice(0, 17);
    const checkStr = String(checkNumber).padStart(checkNumberPadding, '0');

   if (checkType === 'business') {
  return lettersToSymbols(`C${checkStr}C ${routing} ${account}D`);
} else if (checkType === 'cashier') {
  // Format: B<check>B C<routing>C <account>B
  return lettersToSymbols(`B${checkStr}B C${routing}C ${account}B`);
} else {
  // personal
  return lettersToSymbols(`C${routing}C ${account} D${checkStr}D`);
}
  }, [routingNumber, accountNumber, checkNumber, checkType, checkNumberPadding]);

  // When custom mode is toggled, initialize with the default (converted to letters for editing)
  useEffect(() => {
    if (useCustomFormat && !customFormatLetters) {
      const defaultLetters = symbolsToLetters(defaultFormatSymbols);
      setCustomFormatLetters(defaultLetters);
      onCustomFormatChange(defaultFormatSymbols);
    } else if (!useCustomFormat) {
      onCustomFormatChange(null);
    }
  }, [useCustomFormat]);

  const handleCustomStringChange = (value: string) => {
    // Keep only allowed characters: digits, spaces, C, D, B, A
    const filtered = value.toUpperCase().replace(/[^0-9A-D\s]/g, '');
    setCustomFormatLetters(filtered);
    if (useCustomFormat) {
      const symbols = lettersToSymbols(filtered);
      onCustomFormatChange(symbols);
    }
  };

  const handleResetToDefault = () => {
    const defaultLetters = symbolsToLetters(defaultFormatSymbols);
    setCustomFormatLetters(defaultLetters);
    if (useCustomFormat) {
      onCustomFormatChange(defaultFormatSymbols);
    }
  };

  // Live preview with symbols (for display)
  const previewSymbols = useCustomFormat
    ? lettersToSymbols(customFormatLetters)
    : defaultFormatSymbols;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">MICR Line (Bank Encoding)</CardTitle>
        <CardDescription>
          The machine‑readable numbers at the bottom of the check.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Check number padding */}
        <div className="flex items-center gap-4">
          <Label className="w-32">Check number digits</Label>
          <Select
            value={String(checkNumberPadding)}
            onValueChange={(v) => setCheckNumberPadding(Number(v))}
          >
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
  <SelectItem value="3">3 digits</SelectItem>
  <SelectItem value="4">4 digits</SelectItem>
  <SelectItem value="6">6 digits</SelectItem>
  <SelectItem value="9">9 digits</SelectItem>
</SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            (e.g. {String(checkNumber).padStart(checkNumberPadding, '0')})
          </p>
        </div>

        {/* Symbol key */}
        <div className="bg-muted/50 p-3 rounded-md text-sm">
          <p className="font-medium mb-1">MICR Symbol Key:</p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="font-mono bg-background px-1 rounded">C</span> = Transit ⑆ (brackets routing #)</div>
            <div><span className="font-mono bg-background px-1 rounded">D</span> = On-Us ⑉ (brackets account/check #)</div>
            <div><span className="font-mono bg-background px-1 rounded">B</span> = Amount ⑈ (dollar amount)</div>
            <div><span className="font-mono bg-background px-1 rounded">A</span> = Dash ⑇ (separator)</div>
          </div>
        </div>

        {/* Default format preview */}
        <div className="border rounded-md p-3 bg-background">
          <Label className="text-xs uppercase tracking-wider text-muted-foreground">
            Standard format for {checkType} check
          </Label>
          <p className="font-mono text-sm break-all mt-1">{defaultFormatSymbols}</p>
        </div>

        {/* Custom format toggle */}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id={micrToggle}
            checked={useCustomFormat}
            onChange={(e) => setUseCustomFormat(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          <Label htmlFor={micrToggle} className="text-sm font-medium">
            Override with custom MICR line
          </Label>
        </div>

        {useCustomFormat && (
          <div className="space-y-3">
            <div>
              <Label>Custom MICR string (use letters C, D, B, A)</Label>
              <div className="flex gap-2 mt-1">
                <Input
                  value={customFormatLetters}
                  onChange={(e) => handleCustomStringChange(e.target.value)}
                  placeholder="e.g. C123456789C 123456 D001D"
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetToDefault}
                >
                  Reset
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Example: C075903912C 405508B 1001
              </p>
            </div>

            <div className="border rounded-md p-3 bg-background">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Stored MICR symbols
              </Label>
              <p className="font-mono text-sm break-all">{previewSymbols}</p>
            </div>
          </div>
        )}

        {/* Final MICR preview (what will be saved) */}
        <div className="bg-blue-50 border border-blue-200 rounded-md p-3">
          <Label className="text-xs font-semibold text-blue-800 uppercase tracking-wider">
            MICR data
          </Label>
          <p className="font-mono text-sm break-all text-blue-900 mt-1">
            {useCustomFormat ? previewSymbols : defaultFormatSymbols}
          </p>
          <p className="text-xs text-blue-600 mt-1">
            Print Preview shows this data in the embedded MICR font.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}