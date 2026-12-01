from rest_framework import serializers

from .models import User


class UserMiniSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="display_name", read_only=True)
    initials = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "name", "initials", "email", "avatar_url", "color"]
        read_only_fields = fields


class MeSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="display_name", read_only=True)
    initials = serializers.CharField(read_only=True)
    plan = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "name", "initials", "email", "first_name", "last_name", "avatar_url", "color", "estado", "plan"]
        read_only_fields = ["id", "email", "avatar_url", "estado"]

    def get_plan(self, user):
        from apps.trips.models import Trip

        return {
            "nombre": user.plan.nombre if user.plan else None,
            "anuncios": user.con_anuncios,
            "limites": {
                k: user.limite(k) for k in ("viajes_activos", "miembros_por_viaje", "vuelos_mes", "almacenamiento_mb")
            },
            "uso": {
                "viajes_activos": Trip.objects.filter(owner=user, archived=False).count(),
                "vuelos_mes": user.vuelos_usados_mes(),
            },
        }
