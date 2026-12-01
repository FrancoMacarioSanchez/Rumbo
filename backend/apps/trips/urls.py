from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register(r"trips", views.TripViewSet, basename="trip")
T = r"trips/(?P<trip_id>\d+)"
router.register(rf"{T}/members", views.MemberViewSet, basename="trip-members")
router.register(rf"{T}/events", views.EventViewSet, basename="trip-events")
router.register(rf"{T}/ideas", views.IdeaViewSet, basename="trip-ideas")
router.register(rf"{T}/expenses", views.ExpenseViewSet, basename="trip-expenses")
router.register(rf"{T}/checklists", views.ChecklistViewSet, basename="trip-checklists")
router.register(rf"{T}/checklist-items", views.ChecklistItemViewSet, basename="trip-checklist-items")
router.register(rf"{T}/documents", views.DocumentViewSet, basename="trip-documents")
router.register(rf"{T}/notes", views.InfoNoteViewSet, basename="trip-notes")
router.register(rf"{T}/activity", views.ActivityViewSet, basename="trip-activity")

urlpatterns = [
    path("join/<str:code>/", views.join_trip),
    path("geo/search/", views.geo_search),
] + router.urls
