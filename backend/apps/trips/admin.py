from django.contrib import admin

from .models import (
    Activity,
    Checklist,
    ChecklistItem,
    Document,
    Event,
    Expense,
    ExpenseShare,
    FlightInfo,
    Idea,
    InfoNote,
    Trip,
    TripMember,
)


class MemberInline(admin.TabularInline):
    model = TripMember
    extra = 0
    raw_id_fields = ["user"]


@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ["name", "owner", "destination", "start_date", "end_date", "archived", "created_at"]
    list_filter = ["archived"]
    search_fields = ["name", "destination", "owner__email"]
    raw_id_fields = ["owner"]
    inlines = [MemberInline]


class FlightInline(admin.StackedInline):
    model = FlightInfo
    extra = 0
    readonly_fields = ["raw", "last_synced_at", "sync_error"]


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["title", "trip", "kind", "start", "location_name"]
    list_filter = ["kind"]
    search_fields = ["title", "trip__name"]
    raw_id_fields = ["trip", "created_by"]
    inlines = [FlightInline]


@admin.register(FlightInfo)
class FlightInfoAdmin(admin.ModelAdmin):
    list_display = ["flight_number", "flight_date", "status", "dep_iata", "dep_gate", "arr_iata", "arr_baggage", "last_synced_at", "tracking"]
    list_filter = ["status", "tracking"]
    search_fields = ["flight_number"]
    readonly_fields = ["raw"]


class ShareInline(admin.TabularInline):
    model = ExpenseShare
    extra = 0


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ["description", "trip", "amount", "currency", "paid_by", "date", "is_settlement"]
    inlines = [ShareInline]
    raw_id_fields = ["trip", "paid_by", "event"]


class ItemInline(admin.TabularInline):
    model = ChecklistItem
    extra = 0


@admin.register(Checklist)
class ChecklistAdmin(admin.ModelAdmin):
    list_display = ["title", "trip", "kind"]
    inlines = [ItemInline]


admin.site.register(Idea)
admin.site.register(Document)
admin.site.register(InfoNote)
admin.site.register(Activity)
