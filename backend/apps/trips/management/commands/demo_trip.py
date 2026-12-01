from datetime import datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.trips.balances import split_amount
from apps.trips.models import (
    Checklist, ChecklistItem, Event, Expense, ExpenseShare, FlightInfo, Idea, IdeaVote, InfoNote, Trip, TripMember,
)
from apps.trips.services import log

TZ = ZoneInfo("America/Argentina/Buenos_Aires")


class Command(BaseCommand):
    help = "Crea un viaje de ejemplo (Bariloche) para ver la app con datos. Uso: demo_trip --email vos@gmail.com"

    def add_arguments(self, parser):
        parser.add_argument("--email", required=True)

    @transaction.atomic
    def handle(self, *args, email, **opts):
        owner = User.objects.filter(email__iexact=email).first()
        if not owner:
            raise CommandError("Ese email no tiene cuenta. Entrá una vez a la app (o con el ingreso de desarrollo) y repetí.")

        start = timezone.localdate() + timedelta(days=12)
        end = start + timedelta(days=5)
        trip = Trip.objects.create(
            name="Bariloche con amigos", destination="San Carlos de Bariloche, Río Negro", dest_lat=-41.1335, dest_lng=-71.3103,
            emoji="🏔️", cover="mountain", start_date=start, end_date=end, owner=owner, currency="ARS",
            description="Seis días de lagos, cerros y chocolate. Presupuesto aprox. USD 600 por persona sin vuelos.",
        )
        me = TripMember.objects.create(trip=trip, user=owner, role="owner")
        friends = []
        for name in ["Lucía", "Martín", "Sofi"]:
            u, _ = User.objects.get_or_create(email=f"{name.lower().replace('í', 'i')}.demo@rumbo.local", defaults={"username": f"{name.lower()}-demo", "first_name": name})
            friends.append(TripMember.objects.create(trip=trip, user=u, role="editor"))
        guest = TripMember.objects.create(trip=trip, guest_name="Tomi (sin cuenta)", role="viewer")
        everyone = [me, *friends, guest]

        def at(day, h, m=0):
            return datetime.combine(start + timedelta(days=day), time(h, m), tzinfo=TZ)

        ida = Event.objects.create(trip=trip, kind="flight", title="AR1672 · AEP → BRC", start=at(0, 8, 10), end=at(0, 10, 30),
                                   location_name="Aeroparque (AEP)", lat=-34.5592, lng=-58.4156, end_location_name="Bariloche (BRC)",
                                   end_lat=-41.1512, end_lng=-71.1578, provider="Aerolíneas Argentinas", confirmation_code="QX7PLM", created_by=owner)
        FlightInfo.objects.create(event=ida, flight_number="AR1672", flight_date=start, tracking=False, airline_name="Aerolíneas Argentinas",
                                  dep_iata="AEP", dep_city="Buenos Aires", dep_tz="America/Argentina/Buenos_Aires", dep_lat=-34.5592, dep_lng=-58.4156,
                                  dep_terminal="A", dep_gate="7", dep_scheduled=at(0, 8, 10), arr_iata="BRC", arr_city="Bariloche",
                                  arr_tz="America/Argentina/Buenos_Aires", arr_lat=-41.1512, arr_lng=-71.1578, arr_baggage="2", arr_scheduled=at(0, 10, 30),
                                  status="Expected", seats={str(me.id): "14A", str(friends[0].id): "14B"})
        vuelta = Event.objects.create(trip=trip, kind="flight", title="AR1677 · BRC → AEP", start=at(5, 18, 40), end=at(5, 20, 55),
                                      location_name="Bariloche (BRC)", lat=-41.1512, lng=-71.1578, end_location_name="Aeroparque (AEP)",
                                      end_lat=-34.5592, end_lng=-58.4156, provider="Aerolíneas Argentinas", confirmation_code="QX7PLM", created_by=owner)
        FlightInfo.objects.create(event=vuelta, flight_number="AR1677", flight_date=end, tracking=False, airline_name="Aerolíneas Argentinas",
                                  dep_iata="BRC", dep_city="Bariloche", dep_tz="America/Argentina/Buenos_Aires", dep_lat=-41.1512, dep_lng=-71.1578,
                                  dep_scheduled=at(5, 18, 40), arr_iata="AEP", arr_city="Buenos Aires", arr_tz="America/Argentina/Buenos_Aires",
                                  arr_lat=-34.5592, arr_lng=-58.4156, arr_scheduled=at(5, 20, 55), status="Expected")
        Event.objects.create(trip=trip, kind="transport", transport_mode="taxi", title="Remis al centro", start=at(0, 11), end=at(0, 11, 30),
                             location_name="Aeropuerto Bariloche", lat=-41.1512, lng=-71.1578, end_location_name="Cabaña Los Coihues",
                             end_lat=-41.1105, end_lng=-71.4089, phone="+54 294 400-0000", created_by=owner)
        Event.objects.create(trip=trip, kind="lodging", title="Cabaña Los Coihues", start=at(0, 14), end=at(5, 10), provider="Airbnb",
                             location_name="Los Coihues, Bariloche", lat=-41.1105, lng=-71.4089, confirmation_code="HMX4QA2",
                             cost=Decimal("780000"), cost_currency="ARS", notes="La llave está en la caja con código 2580. Wi-Fi en Info útil.", created_by=owner)
        Event.objects.create(trip=trip, kind="activity", title="Cerro Catedral", start=at(1, 9), end=at(1, 17), location_name="Cerro Catedral",
                             lat=-41.1667, lng=-71.4386, cost=Decimal("85000"), cost_currency="ARS", created_by=owner)
        Event.objects.create(trip=trip, kind="food", title="Cena en El Boliche de Alberto", start=at(1, 21), location_name="El Boliche de Alberto",
                             lat=-41.1356, lng=-71.3051, created_by=owner)
        Event.objects.create(trip=trip, kind="activity", title="Circuito Chico en bici", start=at(2, 10), end=at(2, 16), location_name="Circuito Chico",
                             lat=-41.0617, lng=-71.5224, created_by=owner)

        for title, cat, by, votes in [("Kayak en el lago Gutiérrez", "activity", friends[0], [1, 1, 1]),
                                      ("Isla Victoria y Bosque de Arrayanes", "place", friends[1], [1, 1, -1]),
                                      ("Cervecería Patagonia al atardecer", "night", friends[2], [1, 1, 1, 1])]:
            idea = Idea.objects.create(trip=trip, title=title, category=cat, created_by=by.user)
            for m, v in zip(everyone, votes):
                if m.user:
                    IdeaVote.objects.create(idea=idea, user=m.user, value=v)

        def expense(desc, amount, payer, cat, members, day=0):
            e = Expense.objects.create(trip=trip, description=desc, amount=Decimal(amount), currency="ARS", paid_by=payer, category=cat,
                                       date=start + timedelta(days=day), created_by=payer.user or owner)
            for mid, amt in split_amount(Decimal(amount), {m.id: 1 for m in members}).items():
                ExpenseShare.objects.create(expense=e, member_id=mid, amount=amt)

        expense("Cabaña (seña)", "390000", me, "lodging", everyone)
        expense("Súper del primer día", "84500", friends[0], "groceries", everyone)
        expense("Remis aeropuerto", "28000", friends[1], "transport", [me, friends[0], friends[1]])
        expense("Cena El Boliche", "156000", friends[2], "food", everyone, day=1)

        packing = Checklist.objects.create(trip=trip, title="Equipaje del grupo", kind="packing", emoji="🧳")
        for text, who in [("Parlante", friends[1]), ("Mate y termo", me), ("Juegos de mesa", friends[2]), ("Botiquín", None), ("Cadenas para el auto", None)]:
            ChecklistItem.objects.create(checklist=packing, text=text, assigned_to=who)
        todo = Checklist.objects.create(trip=trip, title="Antes de salir", kind="todo", emoji="✅", order=1)
        for text, done in [("Check-in online del vuelo", False), ("Pagar el resto de la cabaña", False), ("Reservar las clases de ski", True)]:
            ChecklistItem.objects.create(checklist=todo, text=text, done=done, done_by=me if done else None)

        InfoNote.objects.create(trip=trip, category="wifi", title="Wi-Fi de la cabaña", body="Red: Coihues_5G\nClave: lago2024", pinned=True, created_by=owner)
        InfoNote.objects.create(trip=trip, category="emergency", title="Emergencias en Bariloche", body="Emergencias: 911\nHospital Zonal: 0294 442-6100", created_by=owner)
        InfoNote.objects.create(trip=trip, category="contact", title="Anfitriona de la cabaña", body="Carla · +54 9 294 400-1234 (WhatsApp)", created_by=owner)

        log(trip, owner, f"{owner.display_name} creó el viaje", icon="sparkles")
        log(trip, None, "✈️ AR1672: ya está asignada la puerta de embarque: 7", icon="plane", important=True)
        self.stdout.write(self.style.SUCCESS(f"Viaje de ejemplo creado (id {trip.id}). Abrí /app/viaje/{trip.id}"))
