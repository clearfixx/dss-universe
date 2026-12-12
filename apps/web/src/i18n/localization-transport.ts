/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-transport.ts
 *
 * 🎯 Purpose:
 * Apollo-backed transport. Converts Apollo errors into the gateway error kinds:
 * a GraphQL NOT_FOUND is a confirmed "locale not available"; anything else
 * that prevents an answer is transient.
 *
 * ⚠️ Important:
 * The abort signal is passed through context.fetchOptions, so an aborted
 * request is cancelled at the HTTP level.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ApolloClient } from "@apollo/client";

import {
  LocalizationActiveLocalesDocument,
  LocalizationCatalogDocument,
} from "@/gql/graphql";

import {
  LocalizationNotFoundError,
  LocalizationUnavailableError,
} from "./localization-errors";
import type { LocalizationTransport } from "./localization-gateway";

type GraphQLErrorLike = { extensions?: { code?: unknown } };
// Apollo 4 exposes GraphQL errors as `errors` (CombinedGraphQLErrors); older
// shapes used `graphQLErrors`. Both are accepted.
type ApolloErrorLike = {
  graphQLErrors?: readonly GraphQLErrorLike[];
  errors?: readonly GraphQLErrorLike[];
};

/** Maps a thrown Apollo error to the localization error kinds. */
export function classifyApolloError(error: unknown): Error {
  const apollo = error as ApolloErrorLike | null;
  const graphQLErrors = apollo?.graphQLErrors ?? apollo?.errors;
  if (Array.isArray(graphQLErrors)) {
    const notFound = graphQLErrors.some(
      (item) => item?.extensions?.code === "NOT_FOUND",
    );
    if (notFound) return new LocalizationNotFoundError();
  }
  return new LocalizationUnavailableError();
}

export function createApolloTransport(
  getClient: () => ApolloClient,
): LocalizationTransport {
  return async (operation, variables, signal) => {
    const client = getClient();
    const context = { fetchOptions: { signal } };
    try {
      if (operation === "activeLocales") {
        const result = await client.query({
          query: LocalizationActiveLocalesDocument,
          fetchPolicy: "no-cache",
          errorPolicy: "none",
          context,
        });
        return result.data;
      }
      const result = await client.query({
        query: LocalizationCatalogDocument,
        variables: { locale: variables.locale ?? "" },
        fetchPolicy: "no-cache",
        errorPolicy: "none",
        context,
      });
      return result.data;
    } catch (error) {
      throw classifyApolloError(error);
    }
  };
}
