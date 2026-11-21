"use client";

import { useEffect, useRef, useState } from "react";

export default function SignPad({
  label,
  saved,
  onSave,
  saveLabel = "บันทึกลายเซ็น",
}: {
  label: string;
  saved?: string; // dataURL ที่บันทึกไว้แล้ว
  onSave: (dataUrl: string) => void;
  saveLabel?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1e3a5f";
  }, [editing]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current!.getContext("2d")!;
    const { x, y } = pos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawing.current = true;
    setDirty(true);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const { x, y } = pos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function up() {
    drawing.current = false;
  }

  function clear() {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setDirty(false);
  }

  function save() {
    const canvas = canvasRef.current!;
    // ตัดพื้นที่ว่างรอบ ๆ ก่อนบันทึก (crop ตามพิกเซลที่วาด)
    const ctx = canvas.getContext("2d")!;
    const { width, height } = canvas;
    const img = ctx.getImageData(0, 0, width, height);
    let minX = width,
      minY = height,
      maxX = 0,
      maxY = 0,
      found = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (img.data[(y * width + x) * 4 + 3] > 0) {
          found = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!found) return;
    const pad = 8;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width, maxX + pad);
    maxY = Math.min(height, maxY + pad);
    const out = document.createElement("canvas");
    out.width = maxX - minX;
    out.height = maxY - minY;
    out.getContext("2d")!.drawImage(canvas, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    onSave(out.toDataURL("image/png"));
    setEditing(false);
    setDirty(false);
  }

  const showPad = editing || !saved;

  return (
    <div className="no-print w-full max-w-xs">
      <div className="mb-1 text-xs font-medium text-gray-600">{label}</div>
      {showPad ? (
        <>
          <canvas
            ref={canvasRef}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            className="h-32 w-full touch-none rounded-lg border-2 border-dashed border-gray-300 bg-white"
          />
          <div className="mt-1.5 flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={!dirty}
              className="rounded-lg bg-violet-600 px-3 py-1 text-xs font-medium text-white hover:bg-violet-700 disabled:bg-gray-300"
            >
              {saveLabel}
            </button>
            <button
              type="button"
              onClick={clear}
              className="rounded-lg border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50"
            >
              ล้าง
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={saved} alt={label} className="h-20 w-full object-contain" />
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-1 text-[11px] text-gray-400 hover:underline"
          >
            แก้ไขลายเซ็น
          </button>
        </div>
      )}
    </div>
  );
}
