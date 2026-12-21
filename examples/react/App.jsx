'use client';

import React, { useRef, useState } from 'react';
import { Inlay } from 'flutter-inlay/react';

// Copy docs/npm/butterfly.svg and docs/npm/spark.svg into your app's public folder.
export default function App() {
  const player = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);

  return (
    <section style={{ maxWidth: 760, margin: '2rem auto', textAlign: 'center' }}>
      <Inlay
        ref={player}
        from="/butterfly.svg"
        to="/spark.svg"
        label="A butterfly that turns into a star"
        autoplay={false}
        onReady={() => setReady(true)}
        onError={setError}
        style={{ borderRadius: 24, overflow: 'hidden' }}
      />
      {error ? (
        <p role="alert">{error.message}</p>
      ) : (
        <button
          type="button"
          disabled={!ready}
          onClick={() => player.current?.toggle()}
          style={{ marginTop: 16, padding: '12px 24px', borderRadius: 32 }}
        >
          {ready ? 'Switch shape' : 'Preparing shapes…'}
        </button>
      )}
    </section>
  );
}
