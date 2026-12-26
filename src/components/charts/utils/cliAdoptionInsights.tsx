import type { ReactNode } from 'react';
import { Link } from '@primer/react';
import type { DailyCliAdoptionTrend } from '../../../domain/calculators/metricCalculators';
import type { RepeatUsage } from '../../../domain/calculators/repeatUsageCalculator';
import type { MetricsStats } from '../../../types/metrics';
import { formatShortDate } from '../../../utils/formatters';

const MIN_SPIKE_USERS = 5;

export interface CliInsight {
  title: string;
  message: ReactNode;
  variant: 'green' | 'blue' | 'red' | 'orange' | 'purple';
}

const CLI_DOCS_URL = 'https://docs.github.com/en/enterprise-cloud@latest/copilot/how-tos/copilot-cli/administer-copilot-cli-for-your-enterprise';

function describeWeeklyUsers(client: string, trend: DailyCliAdoptionTrend[], weeks: RepeatUsage['weeklyActiveUsers']): CliInsight | null {
  const latest = weeks.at(-1);
  const previous = weeks.at(-2);
  if (!latest || !previous) return null;

  const period = `${formatShortDate(latest.startDay)} to ${formatShortDate(latest.endDay)}`;
  const history = `Users by week: ${weeks.map(week => week.activeUsers.toLocaleString()).join(' → ')}.`;
  const people = `${latest.activeUsers.toLocaleString()} ${latest.activeUsers === 1 ? 'person' : 'people'} used ${client} from ${period}`;
  const before = previous.activeUsers.toLocaleString();

  if (latest.activeUsers < previous.activeUsers * 0.8) {
    return {
      title: 'Weekly Users Down',
      variant: 'orange',
      message: `${people}, down from ${before} the week before. ${history} Consider asking developers what is getting in their way.`,
    };
  }

  if (latest.activeUsers <= previous.activeUsers * 1.1) {
    return {
      title: 'Weekly Users Steady',
      variant: 'blue',
      message: `${people}, compared with ${before} the week before. ${history}`,
    };
  }

  const latestDays = trend.filter(day => day.date >= latest.startDay);
  const firstSeen = latestDays.reduce((sum, day) => sum + day.newUsers, 0);
  const busiest = latestDays.reduce<DailyCliAdoptionTrend | null>(
    (top, day) => (!top || day.newUsers > top.newUsers ? day : top),
    null
  );

  if (busiest && busiest.newUsers >= MIN_SPIKE_USERS && busiest.newUsers >= firstSeen / 2) {
    const peak = Math.max(...latestDays.map(day => day.totalActiveUsers));
    const last = latestDays[latestDays.length - 1];
    return {
      title: 'Weekly Users Up After a One-Day Jump',
      variant: 'blue',
      message: `${people}, up from ${before} the week before. ${history} ${busiest.newUsers} of the week’s ${firstSeen} first-seen users arrived on ${formatShortDate(busiest.date)}, so this may reflect a single event rather than steady growth. Daily users peaked at ${peak} that week and stood at ${last.totalActiveUsers} on ${formatShortDate(last.date)}.`,
    };
  }

  return {
    title: 'Weekly Users Up',
    variant: 'green',
    message: `${people}, up from ${before} the week before. ${history}`,
  };
}

function describeRepeatUse(client: string, usage: RepeatUsage): CliInsight | null {
  const { earlierUsers, earlierRepeatUsers, totalUsers, recentStartDay } = usage;
  if (earlierUsers === 0) return null;

  const share = (earlierRepeatUsers / earlierUsers) * 100;
  const recentUsers = totalUsers - earlierUsers;
  const excluded = recentUsers > 0
    ? ` The ${recentUsers} first seen since then ${recentUsers === 1 ? 'is' : 'are'} left out because they have had less than a week to return.`
    : '';
  const message = `${earlierRepeatUsers} of the ${earlierUsers} people first seen before ${formatShortDate(recentStartDay)} used ${client} on at least 2 days (${share.toFixed(0)}%).${excluded}`;

  if (share >= 50) return { title: 'Most Users Came Back', variant: 'green', message };
  if (share >= 30) return { title: 'Some Users Came Back', variant: 'blue', message };
  return {
    title: 'Few Users Came Back',
    variant: 'orange',
    message: `${message} Consider improving onboarding or sharing best practices.`,
  };
}

export function computeCliInsights(
  stats: MetricsStats,
  trend: DailyCliAdoptionTrend[],
  repeatUsage: RepeatUsage,
  { client = 'CLI', clientUsers = stats.cliUsers }: {
    client?: 'CLI' | 'Copilot App';
    clientUsers?: number;
  } = {}
): CliInsight[] {
  const insights: CliInsight[] = [];

  if (clientUsers === 0) {
    insights.push({
      title: `${client} Not in Use`,
      variant: 'red',
      message: (
        <>
          No users have adopted {client === 'CLI' ? 'Copilot CLI' : client} yet.{" "}
          {client === 'CLI' && 'Copilot CLI is now generally available and can significantly boost developer productivity in the terminal. '}
          {client === 'CLI' && <Link
            href={CLI_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            inline
            className="font-medium"
          >
            Enable it for your enterprise →
          </Link>}
        </>
      ),
    });
    return insights;
  }

  if (trend.length < 2) {
    insights.push({
      title: 'Collecting Data',
      variant: 'blue',
      message: `Not enough data to determine ${client} adoption trends yet. Check back after a few more days of usage data.`,
    });
    return insights;
  }

  const adoptionPct = stats.uniqueUsers > 0
    ? (clientUsers / stats.uniqueUsers) * 100
    : 0;

  if (adoptionPct < 5) {
    insights.push({
      title: `Low ${client} Adoption`,
      variant: 'orange',
      message: (
        <>
          Only {adoptionPct.toFixed(1)}% of Copilot users have tried {client === 'CLI' ? 'the CLI' : client}.
          Consider promoting it through internal demos, Slack channels, or developer onboarding.{" "}
          {client === 'CLI' && <Link
            href={CLI_DOCS_URL}
            target="_blank"
            rel="noopener noreferrer"
            inline
            className="font-medium"
          >
            Admin setup guide →
          </Link>}
        </>
      ),
    });
  }

  const weeklyInsight = describeWeeklyUsers(client, trend, repeatUsage.weeklyActiveUsers);
  if (weeklyInsight) insights.push(weeklyInsight);

  const repeatInsight = describeRepeatUse(client, repeatUsage);
  if (repeatInsight) insights.push(repeatInsight);

  return insights;
}