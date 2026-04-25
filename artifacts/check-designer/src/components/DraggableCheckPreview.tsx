import React, { useState, useCallback, useRef } from 'react';
import type { CheckData, FieldOffsets } from '@/lib/checkTypes';

// Coordinates in points (0-612 width, 0-252 height)
interface DraggableFieldProps {
  children: React.ReactNode;
  fieldKey: keyof FieldOffsets;
  defaultX: number;
  defaultY: number;
  offsets: FieldOffsets;
  onOffsetChange: (key: keyof FieldOffsets, x: number, y: number) => void;
  isEditing: boolean;
}

function DraggableField({
  children,
  fieldKey,
  defaultX,
  defaultY,
  offsets,
  onOffsetChange,
  isEditing,
}: DraggableFieldProps) {
  const [isDragging, setIsDragging] = useState(false);
  const startPos = useRef({ x: 0, y: 0 });
  const currentOffset = offsets[fieldKey] || { x: 0, y: 0 };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!isEditing) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    startPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - startPos.current.x;
      const dy = e.clientY - startPos.current.y;
      // Convert screen pixels to points (approximate)
      const scale = 252 / (e.view?.innerHeight || 800); // rough scale
      const newX = currentOffset.x + dx * scale;
      const newY = currentOffset.y - dy * scale; // Y inverted in PDF
      onOffsetChange(fieldKey, newX, newY);
      startPos.current = { x: e.clientX, y: e.clientY };
    },
    [isDragging, currentOffset, fieldKey, onOffsetChange]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  React.useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const offsetX = currentOffset.x;
  const offsetY = currentOffset.y;

  const style: React.CSSProperties = {
    position: 'absolute',
    left: `${((defaultX + offsetX) / 612) * 100}%`,
    top: `${((252 - (defaultY + offsetY)) / 252) * 100}%`,
    cursor: isEditing ? 'grab' : 'default',
    userSelect: 'none',
    zIndex: isDragging ? 1000 : 1,
  };

  if (isEditing) {
    style.outline = '1px dashed #3b82f6';
    style.outlineOffset = '2px';
  }

  return (
    <div style={style} onMouseDown={handleMouseDown}>
      {children}
    </div>
  );
}

interface DraggableCheckPreviewProps {
  checkData: CheckData;
  checkNumber: number;
  isEditing?: boolean;
  onOffsetChange: (offsets: FieldOffsets) => void;
  children: (props: { offsets: FieldOffsets; isEditing: boolean }) => React.ReactNode;
}

export function DraggableCheckPreview({
  checkData,
  checkNumber,
  isEditing = false,
  onOffsetChange,
  children,
}: DraggableCheckPreviewProps) {
  const [offsets, setOffsets] = useState<FieldOffsets>(checkData.fieldOffsets || {});

  const handleOffsetChange = (key: keyof FieldOffsets, x: number, y: number) => {
    const newOffsets = { ...offsets, [key]: { x, y } };
    setOffsets(newOffsets);
    onOffsetChange(newOffsets);
  };

  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: '8.5/3.5' }}>
      {children({ offsets, isEditing })}
    </div>
  );
}

// Re-export the DraggableField for use in preview components
export { DraggableField };