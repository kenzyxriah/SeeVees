from models.common import *
from models.user import RoleEnum
from models.question import QuestionTypeEnum


class QuestionTemplate(Base):
    __tablename__ = "question_templates"

    id: uuid.UUID = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    created_by_id: uuid.UUID = Column(UUID(as_uuid=True), nullable=False)
    creator_role: RoleEnum = Column(SQLEnum(RoleEnum), nullable=False, default=RoleEnum.EMPLOYER)
    title: str = Column(String(255), nullable=False)
    category: str = Column(String(100), nullable=False)
    difficulty: str = Column(String(100), nullable=False)
    type: QuestionTypeEnum = Column(SQLEnum(QuestionTypeEnum), nullable=False)
    content: str = Column(Text, nullable=False)
    options: Optional[dict[str, Any]] = Column(JSONB, nullable=True)
    test_cases: Optional[dict[str, Any]] = Column(JSONB, nullable=True)
    correct_answer: Optional[str] = Column(Text, nullable=True)
    points: int = Column(Integer, nullable=False)
    created_at: dt = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        CheckConstraint("points > 0", name="check_template_points_positive"),
        CheckConstraint("length(trim(content)) > 10", name="check_template_content_okay"),
        CheckConstraint(
            "type = 'ESSAY' OR (correct_answer IS NOT NULL AND length(trim(correct_answer)) > 0)",
            name="check_template_correct_answer_required",
        ),
        CheckConstraint("length(trim(title)) > 0", name="check_template_title_not_empty"),
        CheckConstraint("length(trim(category)) > 0", name="check_template_category_not_empty"),
        CheckConstraint("length(trim(difficulty)) > 0", name="check_template_difficulty_not_empty"),
        CheckConstraint("creator_role = 'EMPLOYER'", name="check_template_creator_role"),
        ForeignKeyConstraint(
            ["created_by_id", "creator_role"],
            ["users.id", "users.role"],
            ondelete="CASCADE"
        ),
    )

    creator = relationship("User", back_populates="question_templates")

    def __init__(
        self,
        *,
        created_by_id: uuid.UUID,
        title: str,
        category: str,
        difficulty: str,
        type: QuestionTypeEnum,
        content: str,
        correct_answer: Optional[str],
        points: int,
        options: Optional[dict[str, Any]] = None,
        test_cases: Optional[dict[str, Any]] = None,
        creator_role: RoleEnum = RoleEnum.EMPLOYER,
        id: Optional[uuid.UUID] = None,
        created_at: Optional[dt] = None,
        **kwargs: Any,
    ) -> None:
        super().__init__(
            created_by_id=created_by_id,
            title=title,
            category=category,
            difficulty=difficulty,
            type=type,
            content=content,
            correct_answer=correct_answer,
            points=points,
            options=options,
            test_cases=test_cases,
            creator_role=creator_role,
            id=id,
            created_at=created_at,
            **kwargs,
        )
