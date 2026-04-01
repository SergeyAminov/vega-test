import { JSX, useEffect, useRef } from 'react';
import 'ol/ol.css';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import OSM from 'ol/source/OSM';
import { fromLonLat } from 'ol/proj';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import { Style, Stroke, Fill, Circle as CircleStyle, Text } from 'ol/style';
import { Coordinate } from 'ol/coordinate';

export default function App (): JSX.Element {
  const mapRef = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const vectorSource = useRef<VectorSource | null>(null);

  useEffect(() => {
    if (!mapRef.current || map.current) return;

    // Источник для векторных данных
    vectorSource.current = new VectorSource();

    // Векторный слой
    const vectorLayer = new VectorLayer({
      source: vectorSource.current,
      style: new Style({
        image: new CircleStyle({
          radius: 6,
          fill: new Fill({ color: 'red' }),
          stroke: new Stroke({ color: 'white', width: 2 }),
        }),
        stroke: new Stroke({
          color: '#3399CC',
          width: 3,
        }),
        text: new Text({
          font: '14px sans-serif',
          fill: new Fill({ color: 'black' }),
          offsetY: -15,
        }),
      }),
    });

    // Инициализация карты
    map.current = new Map({
      target: mapRef.current,
      layers: [
        new TileLayer({
          source: new OSM(),
        }),
        vectorLayer
      ],
      view: new View({
        center: fromLonLat([30.3158, 59.9343]),
        zoom: 10,
      }),
    });

    // Добавление координат
    const coords: Coordinate[] = [
      [28.3158, 59.5343],
      [29.3058, 59.3343],
      [30.3158, 59.7343],
      [29.3258, 59.9343],
      [28.3358, 59.8343],
      [27.3258, 59.6343],
    ];

    // Точки
    coords.forEach((c) => {
      vectorSource.current?.addFeature(new Feature(
        {geometry: new Point(fromLonLat(c))}
      ))
    })

    // Линии
    for (let i = 0; i < coords.length - 1; i++) {
      vectorSource.current?.addFeature(new Feature({
        geometry: new LineString([
          fromLonLat(coords[i]),
          fromLonLat(coords[i+1]),
        ]),
      }))

    }

    return () => {
      if (map.current) {
        map.current.setTarget(undefined);
        map.current = null;
      }
    };
  }, []);

  return <div ref={mapRef} style={{ width: '100%', height: '100%' }} />;
};
