from django.contrib.auth.models import User
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient
from accounts.models import UserProfile
from tasks.models import Project, Tag, Task


class AuthAndSecurityTests(TestCase):
    def setUp(self):
        self.user_a = User.objects.create_user(username="alice", password="password123")
        self.user_b = User.objects.create_user(username="bob", password="password123")
        self.project_a = Project.objects.create(owner=self.user_a, name="Alice Project")
        self.tag_a = Tag.objects.create(owner=self.user_a, name="alice-tag")
        self.task_a = Task.objects.create(
            owner=self.user_a,
            project=self.project_a,
            title="Alice secret task",
        )
        self.client = APIClient()

    def test_unauthenticated_api_blocked(self):
        response = self.client.get("/api/tasks/")
        self.assertEqual(response.status_code, 403)

    def test_register_creates_user_and_profile(self):
        response = self.client.post(
            reverse("register"),
            {
                "username": "charlie",
                "email": "charlie@example.com",
                "password1": "SafePass1234",
                "password2": "SafePass1234",
            },
        )
        self.assertEqual(response.status_code, 302)
        user = User.objects.get(username="charlie")
        self.assertTrue(UserProfile.objects.filter(user=user).exists())

    def test_user_cannot_access_other_users_task(self):
        self.client.force_authenticate(user=self.user_b)
        url = f"/api/tasks/{self.task_a.id}/"
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.patch(url, {"status": "done"}).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)

    def test_user_cannot_attach_other_users_project_or_tag(self):
        self.client.force_authenticate(user=self.user_b)
        bad_project = self.client.post(
            "/api/tasks/",
            {"title": "Sneaky task", "project": self.project_a.id},
            format="json",
        )
        self.assertEqual(bad_project.status_code, 400)

        bad_tag = self.client.post(
            "/api/tasks/",
            {"title": "Sneaky tag task", "tags": [self.tag_a.id]},
            format="json",
        )
        self.assertEqual(bad_tag.status_code, 400)
