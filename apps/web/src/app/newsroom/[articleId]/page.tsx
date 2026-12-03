import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { ErrorState } from "@/components/states/async-states";
import { NewsEditorWorkspace } from "@/features/newsroom/news-editor-workspace";
import {
  loadEditorialArticle,
  loadNewsCategories,
  loadNewsEditorialAccess,
} from "@/features/newsroom/newsroom-data";

export default async function EditNewsPage({
  params,
}: {
  params: Promise<{ articleId: string }>;
}) {
  const { articleId } = await params;
  const [article, categories] = await Promise.all([
    loadEditorialArticle(articleId).catch(() => null),
    loadNewsCategories(),
  ]);
  const access = await loadNewsEditorialAccess();
  return (
    <DssApplicationShell
      pageTitle={article ? { pathname: `/newsroom/${encodeURIComponent(articleId)}`, title: article.title } : undefined}
    >
      {article ? (
        <NewsEditorWorkspace
          article={article}
          categories={categories}
          access={access}
        />
      ) : (
        <ErrorState
          title="Новину не знайдено"
          description="Матеріал недоступний або у вас немає редакційного доступу."
        />
      )}
    </DssApplicationShell>
  );
}
