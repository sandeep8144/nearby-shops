import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { LEAFLET_HTML } from './map/leafletHtml';
import { useMapData } from './map/useMapData';
import type { ShopMapProps } from './ShopMap.types';
import { ShopRadar } from './ShopRadar';

export type { MapShop, ShopMapProps } from './ShopMap.types';

// react-native-webview's class typings don't resolve against React Native 0.88's types; same component, typed props.
const Web = WebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebView> }>;

/**
 * Real street map (OpenStreetMap via Leaflet — free, no API key) in a WebView.
 * Falls back to the built-in radar view if the map can't load (e.g. offline).
 */
export function ShopMap(props: ShopMapProps) {
  const { data, onMessage } = useMapData(props);
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (ready) ref.current?.injectJavaScript(`window.__setData && window.__setData(${JSON.stringify(data)}); true;`);
  }, [ready, data]);

  if (failed) return <ShopRadar {...props} />;
  return (
    <View style={[StyleSheet.absoluteFill, props.style]}>
      <Web
        ref={ref}
        source={{ html: LEAFLET_HTML, baseUrl: 'https://nearby-shops.onrender.com/' }}
        originWhitelist={['*']}
        style={{ flex: 1, backgroundColor: '#EEF2F0' }}
        javaScriptEnabled
        domStorageEnabled
        cacheEnabled
        scrollEnabled={false}
        overScrollMode="never"
        setBuiltInZoomControls={false}
        nestedScrollEnabled
        onMessage={(e: WebViewMessageEvent) => {
          const raw = e.nativeEvent.data;
          if (raw.includes('"ready"')) setReady(true);
          else if (raw.includes('"error"')) setFailed(true);
          else onMessage(raw);
        }}
        onError={() => setFailed(true)}
      />
    </View>
  );
}
