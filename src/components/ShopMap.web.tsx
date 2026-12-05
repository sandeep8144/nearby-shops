import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { LEAFLET_HTML } from './map/leafletHtml';
import { useMapData } from './map/useMapData';
import type { ShopMapProps } from './ShopMap.types';
import { ShopRadar } from './ShopRadar';

export type { MapShop, ShopMapProps } from './ShopMap.types';

/** Web: the same free OpenStreetMap page as the phones, in an iframe. */
export function ShopMap(props: ShopMapProps) {
  const { data, onMessage } = useMapData(props);
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const handler = useRef(onMessage);
  useEffect(() => {
    handler.current = onMessage;
  });

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || typeof e.data?.nearbyMap !== 'string') return;
      const raw: string = e.data.nearbyMap;
      if (raw.includes('"ready"')) setReady(true);
      else if (raw.includes('"error"')) setFailed(true);
      else handler.current(raw);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  useEffect(() => {
    if (ready) frame.current?.contentWindow?.postMessage({ nearbyMapData: data }, '*');
  }, [ready, data]);

  if (failed) return <ShopRadar {...props} />;
  return (
    <View style={[StyleSheet.absoluteFill, props.style]}>
      <iframe ref={frame} srcDoc={LEAFLET_HTML} title="Map" style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}
