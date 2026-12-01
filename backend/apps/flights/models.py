from django.conf import settings
from django.db import models


class FlightLookup(models.Model):
    """Cada consulta a AeroDataBox. `billable` = vuelo nuevo con seguimiento (lo que cuenta para el límite del plan)."""

    charged_to = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="flight_lookups")
    trip_id = models.IntegerField(null=True, blank=True)
    flight_number = models.CharField(max_length=12)
    flight_date = models.DateField(null=True)
    reason = models.CharField(max_length=12)  # create | manual | auto | preview
    ok = models.BooleanField(default=True)
    billable = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
