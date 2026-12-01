from django.contrib import admin

from .models import FlightLookup


@admin.register(FlightLookup)
class FlightLookupAdmin(admin.ModelAdmin):
    list_display = ["created_at", "flight_number", "flight_date", "reason", "ok", "billable", "charged_to"]
    list_filter = ["reason", "ok", "billable"]
    search_fields = ["flight_number", "charged_to__email"]
