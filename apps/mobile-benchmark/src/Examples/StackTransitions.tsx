import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator, type NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

type Prefix = "stack" | "plain";

type Steps = { "Step One": { prefix: Prefix }; "Step Two": { prefix: Prefix } };

function ContinueButton({ prefix, onPress }: { prefix: Prefix; onPress: () => void }) {
  return (
    <View style={styles.footer}>
      <TouchableOpacity testID={`${prefix}-continue`} style={styles.button} onPress={onPress}>
        <Text style={styles.buttonText}>Continue</Text>
      </TouchableOpacity>
    </View>
  );
}

function StepOne({ navigation, route }: NativeStackScreenProps<Steps, "Step One">) {
  const { prefix } = route.params;
  return (
    <View testID={`${prefix}-step-one`} style={styles.container}>
      <Text style={styles.title}>Step one</Text>
      <Text style={styles.hint}>Continue pushes step two.</Text>
      <ContinueButton prefix={prefix} onPress={() => navigation.navigate("Step Two", { prefix })} />
    </View>
  );
}

function StepTwo({ route }: NativeStackScreenProps<Steps, "Step Two">) {
  const { prefix } = route.params;
  const [done, setDone] = useState(false);
  return (
    <View testID={`${prefix}-step-two`} style={styles.container}>
      <Text style={styles.title}>Step two</Text>
      {done ? (
        <Text testID="success-message" style={styles.successText}>
          Step two complete
        </Text>
      ) : (
        <Text style={styles.hint}>Continue completes the flow.</Text>
      )}
      <ContinueButton prefix={prefix} onPress={() => setDone(true)} />
    </View>
  );
}

const Stack = createNativeStackNavigator<Steps>();

function StepsTab() {
  return (
    <Stack.Navigator screenOptions={{ animation: "fade" }}>
      <Stack.Screen name="Step One" component={StepOne} initialParams={{ prefix: "stack" }} />
      <Stack.Screen name="Step Two" component={StepTwo} />
    </Stack.Navigator>
  );
}

function PlainTab() {
  return (
    <Stack.Navigator screenOptions={{ animation: "fade", headerShown: false }}>
      <Stack.Screen name="Step One" component={StepOne} initialParams={{ prefix: "plain" }} />
      <Stack.Screen name="Step Two" component={StepTwo} />
    </Stack.Navigator>
  );
}

const Tab = createBottomTabNavigator();

export default function StackTransitions() {
  return (
    <Tab.Navigator>
      <Tab.Screen
        name="Steps"
        component={StepsTab}
        options={{ headerShown: false, tabBarButtonTestID: "tab-steps" }}
      />
      <Tab.Screen name="Plain" component={PlainTab} options={{ headerShown: false, tabBarButtonTestID: "tab-plain" }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    padding: 24,
    gap: 8,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
  },
  hint: {
    fontSize: 13,
    color: "#666",
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 24,
  },
  button: {
    alignItems: "center",
    backgroundColor: "#111",
    borderRadius: 8,
    paddingVertical: 12,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  successText: {
    fontSize: 20,
    fontWeight: "600",
    color: "#0a0",
  },
});
