/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/localization-transport.ts
 *
 * 🎯 Purpose:
 * Apollo-backed transport for the localization gateway. The client is passed in
 * so production uses the RSC client and tests use a client pointed at a real HTTP
 * server.
 *
 * ⚠️ Important:
 * The signal is passed through `context.fetchOptions`, so an aborted budget
 * cancels the HTTP request itself.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ApolloClient } from "@apollo/client";

import {
  LocalizationActiveLocalesDocument,
  LocalizationCatalogDocument,
} from "@/gql/graphql";

import type { LocalizationTransport } from "./localization-gateway";

export function createApolloTransport(
  getClient: () => ApolloClient,
): LocalizationTransport {
  return async (operation, variables, signal) => {
    const client = getClient();
    const context = { fetchOptions: { signal } };
    if (operation === "activeLocales") {
      const result = await client.query({
        query: LocalizationActiveLocalesDocument,
        fetchPolicy: "no-cache",
        context,
      });
      return result.data;
    }
    const result = await client.query({
      query: LocalizationCatalogDocument,
      variables: { locale: variables.locale ?? "" },
      fetchPolicy: "no-cache",
      context,
    });
    return result.data;
  };
}
