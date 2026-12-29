from django.db.models import Count, Q
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from accounts.models import UserProfile
from tasks.models import Project, Tag, Task
from .filters import TaskFilter
from .permissions import IsOwner
from .serializers import (
    ProjectSerializer,
    TagSerializer,
    TaskCommentSerializer,
    TaskSerializer,
    UserProfileSerializer,
)


class TaskPagination(PageNumberPagination):
    page_size = 8
    page_size_query_param = "page_size"
    max_page_size = 50


class ProjectViewSet(viewsets.ModelViewSet):
    serializer_class = ProjectSerializer
    permission_classes = [IsAuthenticated, IsOwner]
    search_fields = ["name", "description"]

    def get_queryset(self):
        return (
            Project.objects.filter(owner=self.request.user)
            .annotate(
                task_count=Count("tasks"),
                done_count=Count("tasks", filter=Q(tasks__status=Task.Status.DONE)),
            )
            .order_by("name")
        )

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class TagViewSet(viewsets.ModelViewSet):
    serializer_class = TagSerializer
    permission_classes = [IsAuthenticated, IsOwner]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        return Tag.objects.filter(owner=self.request.user).order_by("name")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class TaskViewSet(viewsets.ModelViewSet):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated, IsOwner]
    pagination_class = TaskPagination
    filterset_class = TaskFilter
    search_fields = ["title", "description", "project__name", "tags__name"]
    ordering_fields = ["due_date", "priority", "created_at", "status", "title"]
    ordering = ["-priority", "due_date", "-created_at"]

    def get_queryset(self):
        return (
            Task.objects.filter(owner=self.request.user)
            .select_related("owner", "project")
            .prefetch_related("tags")
            .distinct()
        )

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=True, methods=["get", "post"], url_path="comments")
    def comments(self, request, pk=None):
        task = self.get_object()
        if request.method == "GET":
            queryset = task.comments.select_related("author")
            serializer = TaskCommentSerializer(queryset, many=True)
            return Response(serializer.data)

        serializer = TaskCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(task=task, author=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class StatsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        today = timezone.localdate()
        user = request.user

        counts = Task.objects.filter(owner=user).aggregate(
            total=Count("id"),
            todo=Count("id", filter=Q(status=Task.Status.TODO)),
            in_progress=Count("id", filter=Q(status=Task.Status.IN_PROGRESS)),
            done=Count("id", filter=Q(status=Task.Status.DONE)),
            overdue=Count(
                "id",
                filter=Q(due_date__lt=today) & ~Q(status=Task.Status.DONE),
            ),
        )

        projects = (
            Project.objects.filter(owner=user)
            .annotate(
                task_count=Count("tasks"),
                done_count=Count("tasks", filter=Q(tasks__status=Task.Status.DONE)),
            )
            .values("id", "name", "color", "task_count", "done_count")
            .order_by("name")
        )

        return Response({**counts, "projects": list(projects)})


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserProfileSerializer

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user,
            defaults={"display_name": request.user.username},
        )
        serializer = UserProfileSerializer(profile)
        return Response(serializer.data)

    def patch(self, request):
        profile, _ = UserProfile.objects.get_or_create(
            user=request.user,
            defaults={"display_name": request.user.username},
        )
        serializer = UserProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
