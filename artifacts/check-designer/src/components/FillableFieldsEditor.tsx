import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

interface FillableFieldsEditorProps {
  checkType: 'personal' | 'business' | 'cashier';
  payeeName: string;
  setPayeeName: (value: string) => void;
  amountNumeric: string;
  setAmountNumeric: (value: string) => void;
  amountWords: string;
  setAmountWords: (value: string) => void;
  date: string;
  setDate: (value: string) => void;
  customFractionalRouting: string;
  setCustomFractionalRouting: (value: string) => void;
}

export function FillableFieldsEditor({
  checkType,
  payeeName,
  setPayeeName,
  amountNumeric,
  setAmountNumeric,
  amountWords,
  setAmountWords,
  date,
  setDate,
  customFractionalRouting,
  setCustomFractionalRouting,
}: FillableFieldsEditorProps) {
  // Personal checks are blank — no digital fillable fields
  if (checkType === 'personal') {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Check Details</CardTitle>
          <CardDescription>Personal checks are designed to be filled by hand</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No fillable fields are shown. The check will print blank for handwriting.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Business and cashier's checks get fillable digital fields
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Fillable Check Details</CardTitle>
        <CardDescription>Enter payee and amount information (printed digitally)</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Date</Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              placeholder="MM/DD/YYYY"
            />
          </div>
          <div>
            <Label>Payee Name</Label>
            <Input
              value={payeeName}
              onChange={(e) => setPayeeName(e.target.value)}
              placeholder="John Doe or Company"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Amount ($)</Label>
            <Input
              value={amountNumeric}
              onChange={(e) => setAmountNumeric(e.target.value)}
              placeholder="1,234.56"
            />
          </div>
          <div>
            <Label>Amount in Words</Label>
            <Input
              value={amountWords}
              onChange={(e) => setAmountWords(e.target.value)}
              placeholder="One thousand two hundred thirty-four and 56/100"
            />
          </div>
        </div>
        <div>
          <Label>Fractional Routing Number (optional)</Label>
          <Input
            value={customFractionalRouting}
            onChange={(e) => setCustomFractionalRouting(e.target.value)}
            placeholder="e.g. 12-34/5678"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Overrides the auto-generated ABA fraction shown under the check number.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}