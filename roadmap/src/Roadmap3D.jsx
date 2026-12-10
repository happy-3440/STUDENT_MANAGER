import React, { Component, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';

// Alternating row direction keeps consecutive stops close, including on narrow screens.
export function routePositions(count, columns) {
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const col = row % 2 ? columns - 1 - i % columns : i % columns;
    return [(col - (columns - 1) / 2) * 2, (rows - 1) - row * 2, Math.sin(i * 1.15) * 0.85];
  });
}

function Trail({ stops, active, select }) {
  const { viewport } = useThree();
  const columns = viewport.width < viewport.height ? 3 : 5;
  const points = useMemo(() => routePositions(stops.length, columns), [stops.length, columns]);
  const scale = Math.min(viewport.width / (columns * 2 + 1), viewport.height / (Math.ceil(stops.length / columns) * 2 + 1.8));
  const [hover, setHover] = useState(null);
  return <>
    <ambientLight intensity={1.3}/>
    <directionalLight position={[-3, 5, 6]} intensity={2.4}/>
    <group scale={scale}>
      <Line points={points} color="#77b6b6" lineWidth={2}/>
      {points.map((point, index) => {
        const stop = stops[index];
        const color = index === active ? '#ffcf91' : stop.done ? '#79e5ad' : '#86c7dd';
        return <group key={stop.title} position={point}>
          <mesh scale={hover === index || active === index ? 1.2 : 1}
            onPointerOver={event => { event.stopPropagation(); setHover(index); }}
            onPointerOut={() => setHover(null)}
            onClick={event => { event.stopPropagation(); if (event.delta < 5) select(index); }}>
            <sphereGeometry args={[0.42, 24, 16]}/>
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={index === active ? 0.45 : 0.12}/>
          </mesh>
          <Html center position={[0, 0.57, 0]} style={{pointerEvents:'none', whiteSpace:'nowrap'}}>
            <span className="trail-marker">{stop.done ? '✓ ' : ''}{index + 1}{hover === index ? ' · ' + stop.title : ''}</span>
          </Html>
        </group>;
      })}
    </group>
    <OrbitControls enablePan={false} minZoom={20} maxZoom={130} enableDamping={false}/>
  </>;
}

class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function Roadmap3D({ name, stops, initiallyOpen = false }) {
  const [open, setOpen] = useState(initiallyOpen);
  const [index, setIndex] = useState(0);
  const [reset, setReset] = useState(0);
  const stop = stops[index];
  const fallback = <p className="trail-fallback">3D is unavailable in this browser. Choose a stop below to explore the same roadmap.</p>;
  return <section className="trail" aria-label={name + ' interactive roadmap'}>
    <div className="trail-head"><h4>{name} · 3D roadmap</h4>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide map' : 'Explore in 3D'}</button>
    </div>
    {open && <>
      <div className="trail-instructions">Drag to rotate. Scroll or pinch to zoom. Select a numbered stop to study it.</div>
      <div className="trail-stage">
        <SceneBoundary fallback={fallback}><Canvas key={reset} orthographic camera={{position:[0,0,12], zoom:45, near:0.1, far:100}} frameloop="demand" dpr={[1, 1.5]} fallback={fallback}>
          <Trail stops={stops} active={index} select={setIndex}/>
        </Canvas></SceneBoundary>
        <button type="button" className="trail-reset" onClick={() => setReset(r => r+1)}>Reset view</button>
      </div>
      <label className="trail-select">Roadmap stop
        <select value={index} onChange={event => setIndex(Number(event.target.value))}>
          {stops.map((s,i) => <option key={s.title} value={i}>{i+1}. {s.title}</option>)}
        </select>
      </label>
      <div className="trail-info" aria-live="polite">
        <small>{stop.group} · {index + 1} of {stops.length}{stop.done ? ' · Completed' : ''}</small>
        <h5>{stop.title}</h5><p>{stop.description}</p>
        <a href={stop.href} target={stop.href.startsWith('#') ? undefined : '_blank'} rel="noreferrer">{stop.action}</a>
      </div>
      <div className="trail-nav"><button type="button" disabled={index===0} onClick={() => setIndex(index-1)}>← Previous</button>
        <button type="button" disabled={index===stops.length-1} onClick={() => setIndex(index+1)}>Next stop →</button></div>
    </>}
  </section>;
}
