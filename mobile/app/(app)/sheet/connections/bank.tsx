import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useLocale, useTranslations } from "use-intl";
import { spacing } from "@/design/tokens";
import { useRecordDay } from "@/lib/use-day-month";
import { findInstitution } from "@/modules/institutions/catalog";
import type { FinanceRequest } from "@/modules/open-finance/finance-request";
import {
  banksToAdd,
  type ImportAnswers,
  type ImportQuestion,
} from "@/modules/open-finance/read-models/connect-flow";
import type {
  ConnectionsView,
  ConnectionView,
} from "@/modules/open-finance/read-models/connections";
import {
  issueReasons,
  useConnectFlow,
  type ChosenBank,
} from "@/modules/open-finance/use-connect-flow";
import { useImportQuestion } from "@/modules/open-finance/use-import-question";
import { useConnectionsPage } from "~/connections/data";
import { pasted } from "~/connections/keys-form";
import { PluggyButton, Stage } from "~/connections/parts";
import { FieldGroup, TextField } from "~/forms/fields";
import { Sheet } from "~/forms/sheet";
import { InstitutionPicker } from "~/institutions/picker";
import { SheetWaiting, useCloseSheet } from "~/planning/parts";
import { InstitutionMark } from "~/ui/icon";
import { Button, Card, Notice, Row } from "~/ui/layout";
import { SumLine, SumTotal } from "~/ui/sum";
import { Money, Text } from "~/ui/text";

type Start = "bank" | "id" | "read";

/** Adds a bank, or goes on with one that is here: another identifier, or its data. */
export default function BankSheet() {
  const params = useLocalSearchParams<{
    bank?: string;
    connection?: string;
    start?: "id" | "read";
  }>();
  const t = useTranslations("Connections");
  const { view, failed, reload, request } = useConnectionsPage();
  const connection = view?.connections.find(
    ({ id }) => id === params.connection,
  );
  // What the steps change of a bank must not send them back to the beginning.
  const [first, setFirst] = useState<ConnectionView>();
  if (connection && !first) setFirst(connection);
  if (!view || (params.connection && !connection))
    return (
      <SheetWaiting
        title={t(params.connection ? "pluggyTie" : "add")}
        loading={!view && !failed}
        failed={failed}
      />
    );
  const known = findInstitution(params.bank ?? "");
  return (
    <Steps
      view={view}
      connection={first ?? connection}
      bank={known ? { catalogId: known.id, name: known.name } : undefined}
      start={params.start ?? (known ? "id" : "bank")}
      request={request}
      onChanged={reload}
    />
  );
}

function Steps({
  view,
  connection,
  bank: chosen,
  start,
  request,
  onChanged,
}: {
  view: ConnectionsView;
  connection?: ConnectionView;
  bank?: ChosenBank;
  start: Start;
  request: FinanceRequest;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations("Connections");
  const locale = useLocale();
  const recordDay = useRecordDay();
  const close = useCloseSheet();
  const flow = useConnectFlow({
    connection,
    bank: chosen,
    start,
    request,
    onChanged,
  });
  const { step, depth, busy, error, bank, name } = flow;
  const title = t(connection ? "pluggyTie" : "add");

  if (step === "bank")
    return (
      <InstitutionPicker
        title={title}
        question={t("whichBankNote")}
        only={(typed) => banksToAdd(view, typed)}
        other={(typed) => ({
          value: typed,
          label: t("useTyped", { name: typed }),
          note: t("useTypedNote"),
        })}
        onChoose={(value) => {
          const known = findInstitution(value);
          flow.choose({
            catalogId: known?.id ?? null,
            name: known?.name ?? value,
          });
        }}
      />
    );

  const page = (heading: ReactNode, children: ReactNode) => (
    <Sheet
      title={title}
      onBack={depth > 0 && !busy ? () => flow.back() : undefined}
    >
      {heading}
      {children}
    </Sheet>
  );
  const marked = (text: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <InstitutionMark institutionId={bank.catalogId} />
      <View style={{ flex: 1 }}>
        <Text size="figure" weight="semibold" accessibilityRole="header">
          {text}
        </Text>
        <Text tone="muted-foreground">{name}</Text>
      </View>
    </View>
  );
  const plain = (text: string) => (
    <Text size="figure" weight="semibold" accessibilityRole="header">
      {text}
    </Text>
  );
  const failure = !!error && <Notice tone="danger">{error}</Notice>;

  if (step === "id")
    return page(
      marked(
        t(connection && connection.status !== "revoked" ? "newId" : "pasteId"),
      ),
      <>
        <FieldGroup note={t("pasteIdNote")}>
          <TextField
            {...pasted}
            label={t("itemId")}
            autoFocus
            value={flow.itemId}
            onChangeText={flow.setItemId}
            editable={!busy}
            returnKeyType="done"
            onSubmitEditing={flow.submitItem}
          />
        </FieldGroup>
        {failure}
        <View style={{ gap: spacing[2] }}>
          <Button
            title={t(busy ? "checking" : "bringData")}
            pending={busy}
            disabled={!flow.itemId.trim()}
            onPress={flow.submitItem}
          />
          <PluggyButton variant="ghost" />
        </View>
      </>,
    );

  if (step === "read")
    return page(
      plain(t("bringing")),
      <>
        {failure}
        {busy && (
          <Text tone="muted-foreground" accessibilityLiveRegion="polite">
            {t("fewSeconds")}
          </Text>
        )}
        <Card>
          <Stage state="done" title={t("stepChecked")} note={name} compact />
          <Stage
            state={error ? "late" : "today"}
            title={t("stepReading")}
            note={t("stepReadingNote")}
            compact
          />
          <Stage
            state="plan"
            title={t("stepReady")}
            note={t("stepReadyNote")}
            compact
            quiet
            last
          />
        </Card>
        {failure && (
          <View style={{ gap: spacing[2] }}>
            <Button title={t("tryAgain")} onPress={flow.retry} />
            {flow.atPluggy && <PluggyButton />}
          </View>
        )}
      </>,
    );

  const { question } = flow;
  if (question)
    return page(
      plain(
        question.type === "known"
          ? t(`alreadyHere_${question.resource.kind}`)
          : t("cardDays"),
      ),
      <>
        {failure}
        <Question
          key={question.key}
          question={question}
          answers={flow.answers}
          catalogId={bank.catalogId}
          last={flow.lastQuestion}
          onAnswer={flow.answer}
        />
      </>,
    );

  const { result, arrival, issues } = flow;
  const finish = <Button title={t("finish")} onPress={close} />;
  if (step === "nothing" || !arrival || !result)
    return page(
      marked(t("nothingYet")),
      <>
        <Notice tone="info">{t("awaitingResources")}</Notice>
        {finish}
      </>,
    );

  if (step === "leftOut")
    return page(
      plain(t("leftOutTitle")),
      <>
        <Text tone="muted-foreground">{t("issuesNotice")}</Text>
        <Card flush>
          {issues.map((issue, index) => (
            <Row
              key={`${issue.resourceId}:${issue.externalId}:${index}`}
              title={
                <Text weight="medium">
                  {issue.description || t("issueDescription")}
                </Text>
              }
              note={
                <Text size="small" tone="muted-foreground">
                  {/^\d{4}-\d{2}-\d{2}$/u.test(issue.date)
                    ? recordDay(issue.date)
                    : t("dateUnknown")}
                  {". "}
                  {t(issueReasons[issue.reason])}
                </Text>
              }
              last={index === issues.length - 1}
            />
          ))}
        </Card>
      </>,
    );

  return page(
    marked(t(result.failed ? "connectedInPart" : "connected")),
    <>
      {result.failed > 0 && (
        <Notice tone="danger">
          {result.failedNames?.length
            ? t("failedNotice", {
                names: new Intl.ListFormat(locale).format(result.failedNames),
              })
            : t("failedNoticeUnnamed")}
        </Notice>
      )}
      <Card>
        {arrival.lines.map(({ kind, count, value }) => {
          const label = t(kind === "card" ? "cardsOwed" : `count_${kind}`, {
            count,
          });
          // The bank left a value out: what came is named, and nothing is added up.
          return arrival.total === null ? (
            <Text key={kind} style={{ paddingVertical: 8 }}>
              {label}
            </Text>
          ) : (
            <SumLine
              key={kind}
              state="done"
              label={label}
              value={value}
              minus={kind === "card"}
            />
          );
        })}
        {arrival.total !== null && (
          <SumTotal label={t("inThisBank")} value={arrival.total} />
        )}
        {arrival.entries > 0 && (
          <Text tone="muted-foreground" style={{ marginTop: spacing[3] }}>
            {t("entriesSince", {
              count: arrival.entries,
              day: arrival.since ? recordDay(arrival.since) : "",
              dated: arrival.since ? "yes" : "no",
            })}
          </Text>
        )}
      </Card>
      <View style={{ gap: spacing[2] }}>
        {finish}
        {!connection && (
          <Button
            title={t("addAnother")}
            variant="soft"
            onPress={flow.another}
          />
        )}
        {issues.length > 0 && (
          <Button
            title={t("reviewLeftOut", { count: issues.length })}
            variant="ghost"
            onPress={flow.showLeftOut}
          />
        )}
      </View>
    </>,
  );
}

function Question({
  question,
  answers,
  catalogId,
  last,
  onAnswer,
}: {
  question: ImportQuestion;
  answers: ImportAnswers;
  catalogId: string | null;
  /** Nothing else is asked after this one. */
  last: boolean;
  onAnswer: (answers: ImportAnswers) => void;
}) {
  const t = useTranslations("Connections");
  const { type, resource } = question;
  const { name, days, ...asked } = useImportQuestion(
    question,
    answers,
    onAnswer,
  );
  const what = (
    <Card flush>
      <Row
        lead={<InstitutionMark institutionId={catalogId} />}
        title={
          <Text weight="medium" numberOfLines={3}>
            {name}
          </Text>
        }
        value={
          resource.balance !== null && (
            <Money
              weight="semibold"
              value={resource.balance}
              currency={resource.currency}
            />
          )
        }
        last
      />
    </Card>
  );
  if (type === "known")
    return (
      <>
        {what}
        <Card flush>
          {asked.choices.map(({ value, label, note }, index) => (
            <Row
              key={value}
              title={
                <Text weight="medium" numberOfLines={3}>
                  {label}
                </Text>
              }
              note={note}
              onPress={() => asked.choose(value)}
              last={index === asked.choices.length - 1}
            />
          ))}
        </Card>
      </>
    );
  const { submitDays } = asked;
  return (
    <>
      {what}
      <FieldGroup note={t("cardDaysNote", { card: name })}>
        {(["closingDay", "dueDay"] as const).map((field) => (
          <TextField
            key={field}
            label={t(field)}
            autoFocus={field === "closingDay"}
            keyboardType="number-pad"
            maxLength={2}
            placeholder="1–31"
            value={days[field] ? String(days[field]) : ""}
            onChangeText={(text) => {
              const day = Number(text.replace(/\D/gu, ""));
              if (day <= 31) asked.setDay(field, day || undefined);
            }}
          />
        ))}
      </FieldGroup>
      <Button
        title={t(last ? "bringAll" : "next")}
        disabled={!submitDays}
        onPress={() => submitDays?.()}
      />
    </>
  );
}
