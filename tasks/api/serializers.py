from django.utils import timezone
from rest_framework import serializers
from accounts.models import UserProfile
from tasks.models import Project, Tag, Task, TaskComment


class ProjectSerializer(serializers.ModelSerializer):
    task_count = serializers.IntegerField(read_only=True, default=0)
    done_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Project
        fields = ["id", "name", "description", "color", "created_at", "task_count", "done_count"]
        read_only_fields = ["id", "created_at", "task_count", "done_count"]

    def validate_name(self, value):
        name = value.strip()
        user = self.context["request"].user
        qs = Project.objects.filter(owner=user, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("You already have a project with this name.")
        return name


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ["id", "name", "color"]
        read_only_fields = ["id"]

    def validate_name(self, value):
        name = value.strip()
        user = self.context["request"].user
        qs = Tag.objects.filter(owner=user, name__iexact=name)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("You already have a tag with this name.")
        return name


class TaskCommentSerializer(serializers.ModelSerializer):
    author = serializers.ReadOnlyField(source="author.username")

    class Meta:
        model = TaskComment
        fields = ["id", "author", "body", "created_at"]
        read_only_fields = ["id", "author", "created_at"]

    def validate_body(self, value):
        body = value.strip()
        if not body:
            raise serializers.ValidationError("Comment cannot be empty.")
        return body


class TaskSerializer(serializers.ModelSerializer):
    owner = serializers.ReadOnlyField(source="owner.username")
    project_name = serializers.ReadOnlyField(source="project.name")
    project_color = serializers.ReadOnlyField(source="project.color")
    tag_details = TagSerializer(source="tags", many=True, read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "owner",
            "project",
            "project_name",
            "project_color",
            "tags",
            "tag_details",
            "title",
            "description",
            "status",
            "priority",
            "due_date",
            "is_overdue",
            "created_at",
            "updated_at",
            "completed_at",
        ]
        read_only_fields = ["id", "owner", "created_at", "updated_at", "completed_at"]

    def validate_title(self, value):
        title = value.strip()
        if len(title) < 3:
            raise serializers.ValidationError("Title must be at least 3 characters.")
        return title

    def validate(self, attrs):
        user = self.context["request"].user
        project = attrs.get("project")
        if project is not None and project.owner != user:
            raise serializers.ValidationError({"project": "Invalid project."})

        tags = attrs.get("tags", [])
        for tag in tags:
            if tag.owner != user:
                raise serializers.ValidationError({"tags": "Invalid tag selected."})

        due_date = attrs.get("due_date")
        status = attrs.get("status", Task.Status.TODO)
        if self.instance is None and due_date and status != Task.Status.DONE:
            if due_date < timezone.localdate():
                raise serializers.ValidationError({"due_date": "Due date cannot be in the past."})

        return attrs


class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source="user.username")
    email = serializers.ReadOnlyField(source="user.email")

    class Meta:
        model = UserProfile
        fields = ["username", "email", "display_name", "bio", "timezone", "created_at"]
        read_only_fields = ["username", "email", "created_at"]
