from datetime import timedelta
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from accounts.models import UserProfile
from tasks.models import Project, Tag, Task, TaskComment


class ModelTests(TestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(username="alice", password="password123")
        self.user2 = User.objects.create_user(username="bob", password="password123")

    def test_profile_created_by_signal(self):
        self.assertTrue(UserProfile.objects.filter(user=self.user1).exists())
        self.assertEqual(self.user1.profile.display_name, "alice")

    def test_project_unique_per_owner(self):
        Project.objects.create(owner=self.user1, name="Work")
        Project.objects.create(owner=self.user2, name="Work")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Project.objects.create(owner=self.user1, name="Work")

    def test_completed_at_managed_on_save(self):
        task = Task.objects.create(owner=self.user1, title="Write tests")
        self.assertIsNone(task.completed_at)

        task.status = Task.Status.DONE
        task.save()
        self.assertIsNotNone(task.completed_at)

        task.status = Task.Status.TODO
        task.save()
        self.assertIsNone(task.completed_at)

    def test_is_overdue_property(self):
        today = timezone.localdate()
        overdue_task = Task.objects.create(
            owner=self.user1,
            title="Past task",
            due_date=today - timedelta(days=1),
            status=Task.Status.TODO,
        )
        done_past_task = Task.objects.create(
            owner=self.user1,
            title="Finished task",
            due_date=today - timedelta(days=1),
            status=Task.Status.DONE,
        )
        future_task = Task.objects.create(
            owner=self.user1,
            title="Upcoming task",
            due_date=today + timedelta(days=2),
        )
        no_date_task = Task.objects.create(owner=self.user1, title="Someday task")

        self.assertTrue(overdue_task.is_overdue)
        self.assertFalse(done_past_task.is_overdue)
        self.assertFalse(future_task.is_overdue)
        self.assertFalse(no_date_task.is_overdue)

    def test_tag_and_comment_creation(self):
        project = Project.objects.create(owner=self.user1, name="College")
        tag = Tag.objects.create(owner=self.user1, name="backend")
        task = Task.objects.create(owner=self.user1, project=project, title="Build API")
        task.tags.add(tag)
        comment = TaskComment.objects.create(task=task, author=self.user1, body="First draft")

        self.assertEqual(task.tags.count(), 1)
        self.assertEqual(comment.task, task)
