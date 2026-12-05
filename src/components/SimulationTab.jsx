import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Ruler, CheckCircle2, Move } from 'lucide-react';

// 1 mm = 5 pixels
const SCALE = 5;
const MIN_CANVAS_WIDTH = 720;
const MIN_CANVAS_HEIGHT = 420;

const SimulationTab = ({ 
  appState, setAppState, 
  antPath, setAntPath, 
  currentMeasureTime, setCurrentMeasureTime,
  measuredData, setMeasuredData
}) => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const animationRef = useRef(null);
  const antImgRef = useRef(null);
  const pathSizeRef = useRef({ width: 0, height: 0 });
  const drawRef = useRef(() => {});
  const [imageLoaded, setImageLoaded] = useState(false);
  
  useEffect(() => {
    const img = new Image();
    const basePath = import.meta.env.BASE_URL || '/';
    img.src = `${basePath.endsWith('/') ? basePath : basePath + '/'}mravenec.png`;
    img.onload = () => {
      antImgRef.current = img;
      setImageLoaded(true);
    };
  }, []);
  
  // Animation state
  const [animStartTime, setAnimStartTime] = useState(null);
  const [currentAnimTime, setCurrentAnimTime] = useState(0);

  // Ruler state
  const [ruler, setRuler] = useState({ active: false, start: null, end: null, isDrawing: false });
  const [currentSegmentLength, setCurrentSegmentLength] = useState(0);

  // Auto-activate ruler on step change
  useEffect(() => {
    if (appState === 'measuring') {
      setRuler({ active: true, start: null, end: null, isDrawing: false });
      setCurrentSegmentLength(0);
    }
  }, [appState, currentMeasureTime]);

  // Generate path when appState becomes 'simulating'
  useEffect(() => {
    if (appState === 'idle') {
      pathSizeRef.current = { width: 0, height: 0 };
      return;
    }

    if (appState === 'simulating') {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      const rect = container?.getBoundingClientRect();
      const width = Math.max(canvas?.width || 0, rect ? Math.floor(rect.width) : 0, MIN_CANVAS_WIDTH);
      const height = Math.max(canvas?.height || 0, rect ? Math.floor(rect.height) : 0, MIN_CANVAS_HEIGHT);

      if (canvas) {
        canvas.width = width;
        canvas.height = height;
      }
      pathSizeRef.current = { width, height };
      
      let path = [];
      let t = 0;
      let x = 30; // Start offset
      let y = height / 2;
      let v = (width - 60) / 50; // base speed to cross in ~50s
      let currentAngle = 0;
      let timeInPositiveExtreme = 0;
      let timeInNegativeExtreme = 0;
      let stepCount = 0;

      // Start point at t = 0
      path.push({ x, y, time: 0, angle: 0 });

      while (x < width - 30 && t < 45) {
        // Change angle every 1s (10 steps of 0.1s)
        if (stepCount % 10 === 0) {
          if (timeInPositiveExtreme >= 5) {
            // Force angle to be heavily negative
            currentAngle = (-15 - Math.random() * 15) * (Math.PI / 180);
          } else if (timeInNegativeExtreme >= 5) {
            // Force angle to be heavily positive
            currentAngle = (15 + Math.random() * 15) * (Math.PI / 180);
          } else {
            currentAngle = (Math.random() * 60 - 30) * (Math.PI / 180);
          }

          if (currentAngle >= 15 * (Math.PI / 180)) {
            timeInPositiveExtreme += 1;
            timeInNegativeExtreme = 0;
          } else if (currentAngle <= -15 * (Math.PI / 180)) {
            timeInNegativeExtreme += 1;
            timeInPositiveExtreme = 0;
          } else {
            timeInPositiveExtreme = 0;
            timeInNegativeExtreme = 0;
          }
        }
        
        // Change speed every 2s (20 steps)
        if (stepCount % 20 === 0) {
          v = v * (1 + (Math.random() * 0.4 - 0.2));
        }
        
        let dt = 0.1;
        const prevX = x;
        const prevY = y;
        x += v * Math.cos(currentAngle) * dt;
        y += v * Math.sin(currentAngle) * dt;
        
        // Boundaries
        if (y < 24) { 
          y = 24; 
          currentAngle = Math.abs(currentAngle); 
        }
        if (y > height - 24) { 
          y = height - 24; 
          currentAngle = -Math.abs(currentAngle); 
        }
        
        t += dt;
        stepCount += 1;
        const actualAngle = Math.atan2(y - prevY, x - prevX);
        path.push({ x, y, time: Number(t.toFixed(1)), angle: actualAngle });
      }

      if (path.length > 1) {
        path[0].angle = path[1].angle;
      }
      
      setAntPath(path);
      setAnimStartTime(performance.now());
      setCurrentAnimTime(0);
    }
  }, [appState]);

  // Animation Loop
  const animate = useCallback((now) => {
    if (appState === 'simulating' && antPath.length > 0 && animStartTime) {
      const elapsedSec = (now - animStartTime) / 1000;
      setCurrentAnimTime(elapsedSec);
      
      const maxTime = antPath[antPath.length - 1].time;
      if (elapsedSec >= maxTime) {
        setAppState('measuring');
        setCurrentMeasureTime(5); // Start measuring first 5s segment
      } else {
        animationRef.current = requestAnimationFrame(animate);
      }
    }
  }, [appState, antPath, animStartTime, setAppState, setCurrentMeasureTime]);

  useEffect(() => {
    if (appState === 'simulating') {
      animationRef.current = requestAnimationFrame(animate);
    }
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [appState, animate]);

  // Keep canvas sized to container (and large enough for the active path / scrolling)
  const syncCanvasSize = useCallback(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const rect = container.getBoundingClientRect();
    const availW = Math.floor(rect.width);
    const availH = Math.floor(rect.height);
    const minW = Math.max(MIN_CANVAS_WIDTH, pathSizeRef.current.width);
    const minH = Math.max(MIN_CANVAS_HEIGHT, pathSizeRef.current.height);
    const targetW = Math.max(availW, minW);
    const targetH = Math.max(availH, minH);

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      drawRef.current();
    }
  }, []);

  useEffect(() => {
    let rafId = null;
    const scheduleSync = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncCanvasSize();
      });
    };

    syncCanvasSize();
    const container = containerRef.current;
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      observer = new ResizeObserver(() => {
        scheduleSync();
      });
      observer.observe(container);
    }
    window.addEventListener('resize', scheduleSync);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', scheduleSync);
    };
  }, [syncCanvasSize]);

  useEffect(() => {
    syncCanvasSize();
  }, [appState, syncCanvasSize]);

  // Keep active ant / segment in view inside scrollable canvas container
  useEffect(() => {
    const container = containerRef.current;
    if (!container || antPath.length === 0) return;

    if (appState === 'measuring') {
      const prevTime = currentMeasureTime - 5;
      const prevPoint = antPath.find(p => p.time >= prevTime) || antPath[0];
      const currentPoint = antPath.find(p => p.time >= currentMeasureTime) || antPath[antPath.length - 1];
      const midX = (prevPoint.x + currentPoint.x) / 2;
      const midY = (prevPoint.y + currentPoint.y) / 2;

      const outHorizontally =
        midX < container.scrollLeft + 48 ||
        midX > container.scrollLeft + container.clientWidth - 48;
      const outVertically =
        midY < container.scrollTop + 48 ||
        midY > container.scrollTop + container.clientHeight - 48;

      if (outHorizontally || outVertically) {
        container.scrollTo({
          left: Math.max(0, midX - container.clientWidth / 2),
          top: Math.max(0, midY - container.clientHeight / 2),
          behavior: 'smooth'
        });
      }
    }
  }, [appState, currentMeasureTime, antPath]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || appState !== 'simulating' || antPath.length === 0) return;

    const currentPoint = antPath.find(p => p.time >= currentAnimTime) || antPath[antPath.length - 1];
    if (currentPoint.x > container.scrollLeft + container.clientWidth - 60) {
      container.scrollLeft = Math.max(0, currentPoint.x - container.clientWidth * 0.7);
    }
    if (currentPoint.y < container.scrollTop + 40 || currentPoint.y > container.scrollTop + container.clientHeight - 40) {
      container.scrollTop = Math.max(0, currentPoint.y - container.clientHeight / 2);
    }
  }, [appState, currentAnimTime, antPath]);

  // Main Draw Function
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = canvas.width;
    const height = canvas.height;

    // 1. Draw Millimeter Paper
    ctx.fillStyle = '#fdfbf7';
    ctx.fillRect(0, 0, width, height);

    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += SCALE) {
      ctx.strokeStyle = (x % (SCALE * 10) === 0) ? '#d0c8b6' : '#eeebe1';
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y <= height; y += SCALE) {
      ctx.strokeStyle = (y % (SCALE * 10) === 0) ? '#d0c8b6' : '#eeebe1';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    // Helper to draw Ant (with head pointing in direction of angle)
    const drawAnt = (x, y, color = '#0f2c59', opacity = 1, angle = 0) => {
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.translate(x, y);
      ctx.rotate(angle + Math.PI / 2); // Rotate +90deg because both ant image and fallback head face UP (-y)
      
      if (antImgRef.current) {
        const imgW = 29.04; // 26.4 * 1.1
        const imgH = 29.04;
        ctx.drawImage(antImgRef.current, -imgW/2, -imgH/2, imgW, imgH);
      } else {
        ctx.fillStyle = color;
        // Head (top)
        ctx.beginPath();
        ctx.arc(0, -6, 4, 0, 2 * Math.PI); 
        ctx.fill();
        // Thorax (center)
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, 2 * Math.PI); 
        ctx.fill();
        // Abdomen (bottom)
        ctx.beginPath();
        ctx.arc(0, 7, 5, 0, 2 * Math.PI); 
        ctx.fill();
        // Legs & Antennae
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        [-1, 1].forEach(side => {
          // Antennae
          ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(4 * side, -12); ctx.stroke();
          // Front legs
          ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(6 * side, -5); ctx.stroke();
          // Middle legs
          ctx.beginPath(); ctx.moveTo(0, 1); ctx.lineTo(7 * side, 1); ctx.stroke();
          // Back legs
          ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(6 * side, 8); ctx.stroke();
        });
      }
      ctx.restore();
    };

    if (appState === 'simulating' && antPath.length > 0) {
      // Draw path so far
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(198, 124, 78, 0.4)';
      ctx.lineWidth = 2;
      for (let i = 0; i < antPath.length; i++) {
        if (antPath[i].time > currentAnimTime) break;
        if (i === 0) ctx.moveTo(antPath[i].x, antPath[i].y);
        else ctx.lineTo(antPath[i].x, antPath[i].y);
      }
      ctx.stroke();

      // Find current ant position
      const currentPoint = antPath.find(p => p.time >= currentAnimTime) || antPath[antPath.length - 1];
      drawAnt(currentPoint.x, currentPoint.y, '#0f2c59', 1, currentPoint.angle || 0);
    } 
    else if (appState === 'measuring') {
      // Draw path up to currentMeasureTime
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(198, 124, 78, 0.6)';
      ctx.lineWidth = 2;
      for (let i = 0; i < antPath.length; i++) {
        if (antPath[i].time > currentMeasureTime) break;
        if (i === 0) ctx.moveTo(antPath[i].x, antPath[i].y);
        else ctx.lineTo(antPath[i].x, antPath[i].y);
      }
      ctx.stroke();

      // Draw ghost ant at previous step and current ant at current step
      const prevTime = currentMeasureTime - 5;
      const prevPoint = antPath.find(p => p.time >= prevTime) || antPath[0];
      const currentPoint = antPath.find(p => p.time >= currentMeasureTime) || antPath[antPath.length - 1];
      
      // Step direction of movement between previous and current step
      const stepAngle = Math.atan2(currentPoint.y - prevPoint.y, currentPoint.x - prevPoint.x);

      drawAnt(prevPoint.x, prevPoint.y, '#555555', 0.5, stepAngle); // Ghost
      drawAnt(currentPoint.x, currentPoint.y, '#0f2c59', 1, stepAngle);
    }
    else if (appState === 'done') {
      // Draw full path
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(198, 124, 78, 0.6)';
      ctx.lineWidth = 2;
      for (let i = 0; i < antPath.length; i++) {
        if (i === 0) ctx.moveTo(antPath[i].x, antPath[i].y);
        else ctx.lineTo(antPath[i].x, antPath[i].y);
      }
      ctx.stroke();

      if (antPath.length > 0) {
        const lastPoint = antPath[antPath.length - 1];
        drawAnt(lastPoint.x, lastPoint.y, '#0f2c59', 1, lastPoint.angle || 0);
      }
    }
    else if (appState === 'idle') {
      // Draw ant at start position facing right
      const startX = 30;
      const startY = height / 2;
      drawAnt(startX, startY, '#0f2c59', 1, 0);
    }

    // Draw Ruler
    if (appState === 'measuring' && ruler.start) {
      const endPoint = ruler.end || ruler.start;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(46, 204, 113, 0.8)';
      ctx.lineWidth = 3;
      ctx.moveTo(ruler.start.x, ruler.start.y);
      ctx.lineTo(endPoint.x, endPoint.y);
      ctx.stroke();

      // Draw dots at ends
      ctx.fillStyle = '#27ae60';
      ctx.beginPath(); ctx.arc(ruler.start.x, ruler.start.y, 5, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(endPoint.x, endPoint.y, 5, 0, Math.PI*2); ctx.fill();
      
      // Draw length text (offset above touch point and clamped to canvas bounds)
      const dx = endPoint.x - ruler.start.x;
      const dy = endPoint.y - ruler.start.y;
      const distPx = Math.sqrt(dx*dx + dy*dy);
      const distMm = (distPx / SCALE).toFixed(1);
      const boxW = 68;
      const boxH = 22;
      const labelX = Math.min(Math.max(endPoint.x + 12, 8), width - boxW - 8);
      const labelY = endPoint.y - 38 < 8 ? Math.min(endPoint.y + 16, height - boxH - 8) : endPoint.y - 38;
      
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(labelX, labelY, boxW, boxH);
      ctx.strokeStyle = 'rgba(39, 174, 96, 0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(labelX, labelY, boxW, boxH);
      ctx.fillStyle = '#000';
      ctx.font = '600 12px Inter';
      ctx.fillText(`${distMm} mm`, labelX + 7, labelY + 15);
    }

  }, [appState, antPath, currentAnimTime, currentMeasureTime, ruler]);

  useEffect(() => {
    drawRef.current = draw;
  }, [draw]);

  // Redraw when image finishes loading
  useEffect(() => {
    if (imageLoaded) {
      draw();
    }
  }, [imageLoaded, draw]);

  // Request redraw when dependencies change
  useEffect(() => {
    draw();
  }, [draw]);

  // Unified Pointer Handlers for Ruler (mouse, touch, stylus)
  const getCoordinates = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const handlePointerDown = (e) => {
    if (appState !== 'measuring' || !ruler.active) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    if (e.currentTarget.setPointerCapture) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }
    const { x, y } = getCoordinates(e);
    setRuler(prev => ({ ...prev, start: { x, y }, end: { x, y }, isDrawing: true }));
    setCurrentSegmentLength(0);
  };

  const handlePointerMove = (e) => {
    if (!ruler.isDrawing) return;
    e.preventDefault();
    const { x, y } = getCoordinates(e);
    setRuler(prev => ({ ...prev, end: { x, y } }));
    
    // Update live segment length
    if (ruler.start) {
      const dx = x - ruler.start.x;
      const dy = y - ruler.start.y;
      setCurrentSegmentLength(Math.sqrt(dx * dx + dy * dy) / SCALE);
    }
  };

  const handlePointerUp = (e) => {
    if (ruler.isDrawing) {
      if (e.currentTarget.releasePointerCapture && e.pointerId !== undefined) {
        try {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release errors
        }
      }
      setRuler(prev => ({ ...prev, isDrawing: false }));
    }
  };

  // Save measurement
  const saveMeasurement = () => {
    setMeasuredData(prev => {
      const newData = [...prev];
      // Find previous cumulative distance
      let prevCumDist = 0;
      const prevIdx = newData.findIndex(d => d.time === currentMeasureTime - 5);
      if (prevIdx >= 0 && newData[prevIdx].distance !== '') {
        prevCumDist = Number(newData[prevIdx].distance);
      }
      
      const currentIdx = newData.findIndex(d => d.time === currentMeasureTime);
      if (currentIdx >= 0) {
        newData[currentIdx].distance = (prevCumDist + currentSegmentLength).toFixed(1);
      }
      return newData;
    });

    setRuler({ active: false, start: null, end: null, isDrawing: false });
    setCurrentSegmentLength(0);

    // Advance to next 5s step or finish
    const maxTime = antPath[antPath.length - 1].time;
    if (currentMeasureTime + 5 <= maxTime) {
      setCurrentMeasureTime(currentMeasureTime + 5);
    } else {
      setAppState('done');
    }
  };

  const isRulerDrawMode = appState === 'measuring' && ruler.active;

  return (
    <div className="simulation-wrapper">
      {appState === 'measuring' && (
        <div className="measure-toolbar">
          <div className="measure-toolbar-info">
            <h4 style={{ margin: 0, color: 'var(--color-primary)', fontSize: '0.95rem' }}>
              Krok {currentMeasureTime / 5}: t = {currentMeasureTime} s
            </h4>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#555' }}>
              Změřte vzdálenost mezi šedým (předchozím) a modrým (aktuálním) mravencem.
            </p>
          </div>

          <div className="measure-toolbar-actions">
            <button 
              onClick={() => setRuler(prev => ({ ...prev, active: true, isDrawing: false }))}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: '6px',
                backgroundColor: ruler.active ? 'var(--color-primary)' : 'white',
                border: `1px solid ${ruler.active ? 'var(--color-primary)' : 'var(--color-border)'}`,
                fontWeight: ruler.active ? '600' : '500',
                fontSize: '0.85rem',
                color: ruler.active ? 'white' : 'var(--color-text-primary)'
              }}
            >
              <Ruler size={16} /> Pravítko
            </button>

            <button 
              onClick={() => setRuler(prev => ({ ...prev, active: false, isDrawing: false }))}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: '6px',
                backgroundColor: !ruler.active ? 'var(--color-primary)' : 'white',
                border: `1px solid ${!ruler.active ? 'var(--color-primary)' : 'var(--color-border)'}`,
                fontWeight: !ruler.active ? '600' : '500',
                fontSize: '0.85rem',
                color: !ruler.active ? 'white' : 'var(--color-text-primary)'
              }}
            >
              <Move size={16} /> Posun plátna
            </button>

            {ruler.start && !ruler.isDrawing && (
              <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <span style={{ fontWeight: '700', color: '#27ae60', fontSize: '0.95rem' }}>
                  {currentSegmentLength.toFixed(1)} mm
                </span>
                <button 
                  onClick={saveMeasurement}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '5px',
                    backgroundColor: '#27ae60', color: 'white', padding: '8px 14px',
                    borderRadius: '6px', fontSize: '0.9rem', fontWeight: '600'
                  }}
                >
                  <CheckCircle2 size={16} /> Zapsat
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div ref={containerRef} className="simulation-canvas-scroll">
        <canvas 
          ref={canvasRef} 
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            cursor: isRulerDrawMode ? 'crosshair' : 'grab',
            display: 'block',
            touchAction: isRulerDrawMode ? 'none' : 'pan-x pan-y'
          }}
        />
      </div>
    </div>
  );
};

export default SimulationTab;
