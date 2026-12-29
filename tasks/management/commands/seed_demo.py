from datetime import timedelta
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.utils import timezone
from tasks.models import Project, Tag, Task, TaskComment


class Command(BaseCommand):
    help = "Create sample data for the demo account"

    def handle(self, *args, **options):
        user, created = User.objects.get_or_create(
            username="demo",
            defaults={"email": "demo@example.com"},
        )
        if created:
            user.set_password("demo12345")
            user.save()

        projects = {}
        for name, desc, color in [
            ("Portfolio Site", "Personal website updates", "#1e3a8a"),
            ("Study Plan", "Coursework and interview prep", "#2563eb"),
            ("Personal", "Errands and daily reminders", "#3b82f6"),
        ]:
            project, _ = Project.objects.get_or_create(
                owner=user,
                name=name,
                defaults={"description": desc, "color": color},
            )
            projects[name] = project

        tags = {}
        for name, color in [
            ("backend", "#1e40af"),
            ("frontend", "#0284c7"),
            ("urgent", "#2563eb"),
            ("docs", "#60a5fa"),
        ]:
            tag, _ = Tag.objects.get_or_create(
                owner=user,
                name=name,
                defaults={"color": color},
            )
            tags[name] = tag

        today = timezone.localdate()
        sample_tasks = [
            (
                "Finish API serializers",
                "Add validation for project and tag ownership.",
                "Portfolio Site",
                Task.Status.IN_PROGRESS,
                Task.Priority.HIGH,
                today + timedelta(days=1),
                ["backend", "urgent"],
            ),
            (
                "Design task dashboard layout",
                "Keep it clean with a white and blue theme.",
                "Portfolio Site",
                Task.Status.TODO,
                Task.Priority.HIGH,
                today - timedelta(days=2),
                ["frontend", "urgent"],
            ),
            (
                "Write unit tests for models",
                "Check unique constraints and overdue logic.",
                "Portfolio Site",
                Task.Status.DONE,
                Task.Priority.MEDIUM,
                today - timedelta(days=1),
                ["backend"],
            ),
            (
                "Review SQL indexing notes",
                "Practice composite indexes in PostgreSQL.",
                "Study Plan",
                Task.Status.TODO,
                Task.Priority.MEDIUM,
                today + timedelta(days=3),
                ["backend", "docs"],
            ),
            (
                "Practice REST status codes",
                "Memo 200, 201, 204, 400, 403, and 404 cases.",
                "Study Plan",
                Task.Status.IN_PROGRESS,
                Task.Priority.MEDIUM,
                today + timedelta(days=2),
                ["docs"],
            ),
            (
                "Update README setup steps",
                "Add PostgreSQL and seed command instructions.",
                "Portfolio Site",
                Task.Status.TODO,
                Task.Priority.LOW,
                today + timedelta(days=5),
                ["docs"],
            ),
            (
                "Fix mobile navbar spacing",
                "Test layout at 375px width.",
                "Portfolio Site",
                Task.Status.TODO,
                Task.Priority.MEDIUM,
                today + timedelta(days=4),
                ["frontend"],
            ),
            (
                "Organize project folders",
                "Keep config, apps, and static files separated.",
                "Study Plan",
                Task.Status.DONE,
                Task.Priority.LOW,
                today - timedelta(days=3),
                ["docs"],
            ),
            (
                "Renew domain name",
                "Check auto-renewal settings before expiry.",
                "Personal",
                Task.Status.TODO,
                Task.Priority.HIGH,
                today,
                ["urgent"],
            ),
            (
                "Back up study notes",
                "Save copies to cloud storage.",
                "Personal",
                Task.Status.DONE,
                Task.Priority.LOW,
                today - timedelta(days=4),
                [],
            ),
        ]

        first_task = None
        for title, desc, project_name, status, priority, due, tag_names in sample_tasks:
            task, _ = Task.objects.get_or_create(
                owner=user,
                title=title,
                defaults={
                    "description": desc,
                    "project": projects[project_name],
                    "status": status,
                    "priority": priority,
                    "due_date": due,
                },
            )
            if tag_names:
                task.tags.set([tags[name] for name in tag_names])
            if first_task is None:
                first_task = task

        if first_task and not first_task.comments.exists():
            TaskComment.objects.get_or_create(
                task=first_task,
                author=user,
                body="Started checking ownership rules in the serializer.",
            )
            TaskComment.objects.get_or_create(
                task=first_task,
                author=user,
                body="Need to add tests for invalid project IDs next.",
            )

        self.stdout.write(self.style.SUCCESS("Demo data is ready (demo / demo12345)."))
