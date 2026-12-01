import {
  Plane, Hotel, Car, Ticket, UtensilsCrossed, MapPin, Bus, TrainFront, Ship, CarTaxiFront, Footprints, Bike,
  Moon, Sparkles, ShoppingBag, ShoppingCart, Wallet, Phone, Siren, Wifi, Banknote, HeartPulse, FileText, Info,
} from 'lucide-react'

export const KINDS = {
  flight: { label: 'Vuelo', icon: Plane, emoji: '✈️' },
  lodging: { label: 'Alojamiento', icon: Hotel, emoji: '🏨' },
  transport: { label: 'Traslado', icon: Car, emoji: '🚗' },
  activity: { label: 'Actividad', icon: Ticket, emoji: '🎟️' },
  food: { label: 'Comida', icon: UtensilsCrossed, emoji: '🍽️' },
  other: { label: 'Otro', icon: MapPin, emoji: '📍' },
}

export const MODES = {
  car: { label: 'Auto', icon: Car },
  bus: { label: 'Micro', icon: Bus },
  train: { label: 'Tren', icon: TrainFront },
  ferry: { label: 'Barco', icon: Ship },
  taxi: { label: 'Taxi / remis', icon: CarTaxiFront },
  walk: { label: 'A pie', icon: Footprints },
  bike: { label: 'Bici', icon: Bike },
  other: { label: 'Otro', icon: MapPin },
}

export const IDEA_CATS = {
  activity: { label: 'Actividad', emoji: '🎟️' },
  food: { label: 'Comida', emoji: '🍕' },
  place: { label: 'Lugar', emoji: '📸' },
  lodging: { label: 'Alojamiento', emoji: '🏨' },
  night: { label: 'Salida', emoji: '🍹' },
  other: { label: 'Otro', emoji: '💡' },
}

export const EXPENSE_CATS = {
  food: { label: 'Comida', icon: UtensilsCrossed, color: '#e0457b' },
  lodging: { label: 'Alojamiento', icon: Hotel, color: '#8b5cf6' },
  transport: { label: 'Transporte', icon: Car, color: '#f2994a' },
  activities: { label: 'Actividades', icon: Ticket, color: '#ff6b4a' },
  shopping: { label: 'Compras', icon: ShoppingBag, color: '#2f80ed' },
  groceries: { label: 'Súper', icon: ShoppingCart, color: '#16a085' },
  other: { label: 'Otro', icon: Wallet, color: '#8a8f9c' },
}

export const NOTE_CATS = {
  general: { label: 'General', icon: Info, color: 'sky' },
  contact: { label: 'Contactos', icon: Phone, color: 'green' },
  emergency: { label: 'Emergencias', icon: Siren, color: 'red' },
  wifi: { label: 'Wi-Fi y claves', icon: Wifi, color: 'purple' },
  money: { label: 'Plata y cambio', icon: Banknote, color: 'amber' },
  health: { label: 'Salud y seguros', icon: HeartPulse, color: 'red' },
  docs: { label: 'Documentación', icon: FileText, color: 'sky' },
}

export const CHECKLIST_KINDS = {
  packing: { label: 'Equipaje', emoji: '🧳' },
  todo: { label: 'Pendientes', emoji: '✅' },
  shared: { label: 'Compartida', emoji: '🛒' },
  docs: { label: 'Documentación', emoji: '🛂' },
}

export const TRIP_EMOJIS = ['✈️', '🏖️', '🏔️', '🌴', '🗽', '🗼', '🏝️', '⛷️', '🚐', '🍷', '🎡', '🌎', '🏕️', '🚢', '🌋', '🎉']
export const COVERS = ['sunset', 'ocean', 'forest', 'desert', 'night', 'candy', 'mountain', 'lagoon']
export const CURRENCIES = ['ARS', 'USD', 'EUR', 'BRL', 'CLP', 'UYU', 'PYG', 'MXN', 'COP', 'PEN', 'GBP']

export const FLIGHT_STATUS = {
  Unknown: { label: 'Sin datos', tone: 'muted' },
  Expected: { label: 'Programado', tone: 'ok' },
  CheckIn: { label: 'Check-in abierto', tone: 'ok' },
  Boarding: { label: 'Embarcando', tone: 'live' },
  GateClosed: { label: 'Puerta cerrada', tone: 'live' },
  Departed: { label: 'Despegó', tone: 'live' },
  EnRoute: { label: 'En vuelo', tone: 'live' },
  Approaching: { label: 'Aterrizando', tone: 'live' },
  Delayed: { label: 'Demorado', tone: 'bad' },
  Arrived: { label: 'Aterrizó', tone: 'ok' },
  Canceled: { label: 'Cancelado', tone: 'bad' },
  CanceledUncertain: { label: 'Posible cancelación', tone: 'bad' },
  Diverted: { label: 'Desviado', tone: 'bad' },
}

export const ROLES = { owner: 'Organizador', editor: 'Puede editar', viewer: 'Solo ver' }

export const ACTIVITY_ICONS = { Sparkles, Moon }
