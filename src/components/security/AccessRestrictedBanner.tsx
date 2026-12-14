"use client";

import React, { useEffect, useState } from "react";
import { Modal, Button, Alert, Space, Typography, message } from "antd";
import {
  LockOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  LogoutOutlined,
} from "@ant-design/icons";
import { signOut } from "next-auth/react";
import {
  ACCESS_RESTRICTED_EVENT,
  AccessRestrictedPayload,
  clearCachedClientCoords,
  requestBrowserGeoCoords,
} from "../../lib/access-restriction";

const { Text } = Typography;

export const AccessRestrictedBanner: React.FC = () => {
  const [payload, setPayload] = useState<AccessRestrictedPayload | null>(null);
  const [requestingGps, setRequestingGps] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<AccessRestrictedPayload>;
      setPayload(
        custom.detail || {
          message:
            "Access restricted to authorized company networks or locations.",
        },
      );
    };

    window.addEventListener(ACCESS_RESTRICTED_EVENT, handler);
    return () => {
      window.removeEventListener(ACCESS_RESTRICTED_EVENT, handler);
    };
  }, []);

  const handleShareLocation = async () => {
    setRequestingGps(true);
    try {
      await requestBrowserGeoCoords();
      message.success("Location captured. Retrying access...");
      setPayload(null);
      window.location.reload();
    } catch (err: any) {
      message.error(
        err?.message || "Could not obtain GPS location from browser.",
      );
    } finally {
      setRequestingGps(false);
    }
  };

  const handleRetry = () => {
    setPayload(null);
    window.location.reload();
  };

  const handleSignOut = async () => {
    clearCachedClientCoords();
    setPayload(null);
    await signOut({ callbackUrl: "/signin" });
  };

  return (
    <Modal
      open={Boolean(payload)}
      closable={false}
      maskClosable={false}
      centered
      footer={null}
      title={
        <Space>
          <LockOutlined style={{ color: "#cf1322" }} />
          <span>Access Restricted</span>
        </Space>
      }
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Alert
          type="error"
          showIcon
          message="Authorized Network or Location Required"
          description={
            payload?.message ||
            "Your company requires access from an authorized IP address or location."
          }
        />

        {payload?.detectedIp && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            Detected IP address: <Text code>{payload.detectedIp}</Text>
          </Text>
        )}

        <Text type="secondary" style={{ fontSize: 13 }}>
          Please connect to your authorized hotel/office Wi-Fi or VPN, or contact
          your company administrator to allowlist your network.
        </Text>

        <Space wrap style={{ justifyContent: "flex-end", width: "100%" }}>
          {payload?.requireGps && (
            <Button
              type="primary"
              icon={<EnvironmentOutlined />}
              loading={requestingGps}
              onClick={handleShareLocation}
            >
              Share Current Location
            </Button>
          )}
          <Button icon={<ReloadOutlined />} onClick={handleRetry}>
            Retry
          </Button>
          <Button danger icon={<LogoutOutlined />} onClick={handleSignOut}>
            Sign Out
          </Button>
        </Space>
      </Space>
    </Modal>
  );
};
