from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("legal", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="solicitud",
            name="ticket_hub",
            field=models.PositiveIntegerField(blank=True, editable=False, help_text="Número del ticket en el CoreX Hub", null=True),
        ),
    ]
