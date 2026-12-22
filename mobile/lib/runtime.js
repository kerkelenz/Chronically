// Expo Go ships a fixed set of native modules, so anything we add ourselves is
// missing there. The app still has to open in it (README, "Mobile"), so each
// native feature checks this and falls back or stays quiet.
import Constants, { ExecutionEnvironment } from "expo-constants";

export const isExpoGo = Constants?.executionEnvironment === ExecutionEnvironment?.StoreClient;
