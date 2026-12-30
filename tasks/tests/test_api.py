from datetime import timedelta
from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from tasks.models import Project, Tag, Task


class TaskAPITests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="alice", password="password123")
        self.project = Project.objects.create(owner=self.user, name="Portfolio")
        self.tag = Tag.objects.create(owner=self.user, name="backend")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_create_update_delete_task(self):
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        create_res = self.client.post(
            "/api/tasks/",
            {
                "title": "Deploy app",
                "description": "Push to Railway",
                "project": self.project.id,
                "tags": [self.tag.id],
                "priority": 3,
                "due_date": tomorrow,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, 201)
        self.assertEqual(create_res.data["owner"], "alice")
        task_id = create_res.data["id"]

        patch_res = self.client.patch(
            f"/api/tasks/{task_id}/",
            {"status": "done"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["status"], "done")
        self.assertIsNotNone(patch_res.data["completed_at"])

        delete_res = self.client.delete(f"/api/tasks/{task_id}/")
        self.assertEqual(delete_res.status_code, 204)
        self.assertFalse(Task.objects.filter(id=task_id).exists())

    def test_filters_search_ordering_and_pagination(self):
        today = timezone.localdate()
        for idx in range(9):
            t = Task.objects.create(
                owner=self.user,
                project=self.project,
                title=f"Item {idx}",
                status=Task.Status.TODO if idx < 7 else Task.Status.DONE,
                priority=Task.Priority.HIGH if idx == 0 else Task.Priority.LOW,
                due_date=today - timedelta(days=1) if idx == 0 else today + timedelta(days=idx),
            )
            t.tags.add(self.tag)

        list_res = self.client.get("/api/tasks/")
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(list_res.data["count"], 9)
        self.assertEqual(len(list_res.data["results"]), 8)
        self.assertIsNotNone(list_res.data["next"])
        self.assertIsNone(list_res.data["previous"])

        overdue_res = self.client.get("/api/tasks/?overdue=true")
        self.assertEqual(overdue_res.data["count"], 1)

        done_res = self.client.get("/api/tasks/?status=done")
        self.assertEqual(done_res.data["count"], 2)

        search_res = self.client.get("/api/tasks/?search=Item+0")
        self.assertEqual(search_res.data["count"], 1)

        ordered_res = self.client.get("/api/tasks/?ordering=title")
        self.assertEqual(ordered_res.data["results"][0]["title"], "Item 0")

    def test_comments_endpoint(self):
        task = Task.objects.create(owner=self.user, title="Review PR")
        post_res = self.client.post(
            f"/api/tasks/{task.id}/comments/",
            {"body": "Looks good"},
            format="json",
        )
        self.assertEqual(post_res.status_code, 201)
        self.assertEqual(post_res.data["author"], "alice")

        get_res = self.client.get(f"/api/tasks/{task.id}/comments/")
        self.assertEqual(get_res.status_code, 200)
        self.assertEqual(len(get_res.data), 1)

    def test_stats_endpoint_accuracy(self):
        today = timezone.localdate()
        Task.objects.create(
            owner=self.user,
            project=self.project,
            title="Overdue task",
            due_date=today - timedelta(days=2),
            status=Task.Status.TODO,
        )
        Task.objects.create(
            owner=self.user,
            project=self.project,
            title="Active task",
            status=Task.Status.IN_PROGRESS,
        )
        Task.objects.create(
            owner=self.user,
            project=self.project,
            title="Finished task",
            status=Task.Status.DONE,
        )

        res = self.client.get("/api/stats/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["total"], 3)
        self.assertEqual(res.data["todo"], 1)
        self.assertEqual(res.data["in_progress"], 1)
        self.assertEqual(res.data["done"], 1)
        self.assertEqual(res.data["overdue"], 1)
        self.assertEqual(res.data["projects"][0]["task_count"], 3)
        self.assertEqual(res.data["projects"][0]["done_count"], 1)

    def test_task_list_avoids_n_plus_one(self):
        t1 = Task.objects.create(owner=self.user, project=self.project, title="One")
        t2 = Task.objects.create(owner=self.user, project=self.project, title="Two")
        t1.tags.add(self.tag)
        t2.tags.add(self.tag)

        with CaptureQueriesContext(connection) as small_ctx:
            self.client.get("/api/tasks/")

        for idx in range(6):
            t = Task.objects.create(owner=self.user, project=self.project, title=f"Extra {idx}")
            t.tags.add(self.tag)

        with CaptureQueriesContext(connection) as large_ctx:
            self.client.get("/api/tasks/")

        self.assertEqual(len(small_ctx), len(large_ctx))

    def test_past_due_date_rejected_on_create(self):
        yesterday = (timezone.localdate() - timedelta(days=1)).isoformat()
        res = self.client.post(
            "/api/tasks/",
            {"title": "Old deadline", "due_date": yesterday},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
