import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { EVENT_INFO } from '../data/eventSchedule';

const EventContext = createContext(null);

export function EventProvider({ children }) {
  const [serverOnline, setServerOnline] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [eventState, setEventState] = useState({
    eventStatus: 'Scheduled',
    trackingEnabled: true,
    lunchOrderingEnabled: false,
    lunchOrderingLocked: false,
    arrivedCount: 0,
  });
  const [eventConfig, setEventConfig] = useState({
    startName: EVENT_INFO.startLocation.name,
    startCoords: { lat: EVENT_INFO.startLocation.lat, lng: EVENT_INFO.startLocation.lng },
    destName: EVENT_INFO.destination.name,
    destCoords: { lat: EVENT_INFO.destination.lat, lng: EVENT_INFO.destination.lng },
    geofenceRadiusMeters: 120,
  });

  useEffect(() => {
    let active = true;

    api
      .get('/health')
      .then((res) => {
        if (!active) return;
        setServerOnline(true);
        setDbConnected(Boolean(res.data?.dbConnected));
        if (res.data?.eventConfig) {
          setEventConfig(res.data.eventConfig);
        }
      })
      .catch(() => {
        if (active) setServerOnline(false);
      });

    api
      .get('/event')
      .then((res) => {
        if (active && res.data?.event) {
          setEventState(res.data.event);
        }
      })
      .catch(() => {});

    const socket = getSocket();
    const onConnect = () => active && setSocketConnected(true);
    const onDisconnect = () => active && setSocketConnected(false);
    const onEventSync = (nextEvent) => {
      if (active && nextEvent) setEventState(nextEvent);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('event:started', onEventSync);
    socket.on('event:paused', onEventSync);
    socket.on('event:updated', onEventSync);
    if (socket.connected) setSocketConnected(true);

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('event:started', onEventSync);
      socket.off('event:paused', onEventSync);
      socket.off('event:updated', onEventSync);
    };
  }, []);

  return (
    <EventContext.Provider
      value={{
        serverOnline,
        dbConnected,
        socketConnected,
        eventConfig,
        eventState,
      }}
    >
      {children}
    </EventContext.Provider>
  );
}

export function useEvent() {
  return useContext(EventContext);
}
