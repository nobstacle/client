"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Divider,
  Form,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Typography,
  message,
} from "antd";
import {
  SafetyCertificateOutlined,
  EnvironmentOutlined,
  PlusOutlined,
  SaveOutlined,
  ReloadOutlined,
  AuditOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { nobstacleBackendApiInstance } from "../../../../lib/custom-instance";
import { requestBrowserGeoCoords } from "../../../../lib/access-restriction";

const { Title, Text } = Typography;

type AccessRestrictionMode =
  | "ip_only"
  | "location_only"
  | "ip_or_location"
  | "ip_and_location";

interface CompanyAccessPolicy {
  companyId: number;
  accessRestrictionEnabled: boolean;
  accessRestrictionMode: AccessRestrictionMode;
  allowedIpRanges: string[];
  allowedCountries: string[];
  geofenceLat: number | null;
  geofenceLng: number | null;
  geofenceRadiusMeters: number | null;
  restrictGuestPairing: boolean;
  restrictPublicForms: boolean;
  shortLivedMediaUrls: boolean;
}

interface SecurityAuditRow {
  id: number;
  action: string;
  resourceType?: string | null;
  ipAddress?: string | null;
  countryCode?: string | null;
  allowed: boolean;
  reason?: string | null;
  createdAt: string;
}

const COMMON_COUNTRY_OPTIONS = [
  { label: "United Arab Emirates (AE)", value: "AE" },
  { label: "United States (US)", value: "US" },
  { label: "United Kingdom (GB)", value: "GB" },
  { label: "Switzerland (CH)", value: "CH" },
  { label: "Germany (DE)", value: "DE" },
  { label: "France (FR)", value: "FR" },
  { label: "Saudi Arabia (SA)", value: "SA" },
  { label: "Qatar (QA)", value: "QA" },
  { label: "Turkey (TR)", value: "TR" },
  { label: "India (IN)", value: "IN" },
  { label: "Singapore (SG)", value: "SG" },
  { label: "Spain (ES)", value: "ES" },
  { label: "Italy (IT)", value: "IT" },
];

export const CompanyAccessPolicyCard: React.FC<{ companyId?: number }> = ({
  companyId,
}) => {
  const { data: session } = useSession();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [currentClient, setCurrentClient] = useState<{
    ip: string;
    countryCode: string | null;
  }>({ ip: "", countryCode: null });
  const [auditLogs, setAuditLogs] = useState<SecurityAuditRow[]>([]);

  const roles: string[] = Array.isArray(session?.user?.Roles)
    ? (session?.user?.Roles as string[])
    : [];
  const isSuperAdmin = roles.includes("SAdmin");
  const isAdmin = isSuperAdmin || roles.includes("Admin");
  const targetCompanyId = companyId ?? session?.user?.companyId;

  const enabled = Form.useWatch("accessRestrictionEnabled", form);
  const mode: AccessRestrictionMode =
    Form.useWatch("accessRestrictionMode", form) || "ip_only";
  const allowedIpRanges: string[] = Form.useWatch("allowedIpRanges", form) || [];

  const showIpSection = mode !== "location_only";
  const showLocationSection = mode !== "ip_only";

  const fetchPolicy = useCallback(async () => {
    if (!targetCompanyId || !isAdmin) return;
    setLoading(true);
    try {
      const res = await nobstacleBackendApiInstance<{
        policy: CompanyAccessPolicy;
        currentClient: { ip: string; countryCode: string | null };
        auditLogs: SecurityAuditRow[];
      }>({
        url: `/api/v1/company/${targetCompanyId}/access-policy`,
        method: "GET",
      });

      if (res?.policy) {
        form.setFieldsValue({
          accessRestrictionEnabled: res.policy.accessRestrictionEnabled,
          accessRestrictionMode: res.policy.accessRestrictionMode || "ip_only",
          allowedIpRanges: res.policy.allowedIpRanges || [],
          allowedCountries: res.policy.allowedCountries || [],
          geofenceLat: res.policy.geofenceLat,
          geofenceLng: res.policy.geofenceLng,
          geofenceRadiusMeters: res.policy.geofenceRadiusMeters,
          restrictGuestPairing: res.policy.restrictGuestPairing ?? false,
          restrictPublicForms: res.policy.restrictPublicForms ?? false,
          shortLivedMediaUrls: res.policy.shortLivedMediaUrls ?? true,
        });
      }
      if (res?.currentClient) {
        setCurrentClient(res.currentClient);
      }
      setAuditLogs(Array.isArray(res?.auditLogs) ? res.auditLogs : []);
    } catch (err: any) {
      message.error(
        err?.response?.data?.message ||
          "Failed to load company access restriction settings",
      );
    } finally {
      setLoading(false);
    }
  }, [targetCompanyId, isAdmin, form]);

  useEffect(() => {
    fetchPolicy();
  }, [fetchPolicy]);

  if (!isAdmin || !targetCompanyId) {
    return null;
  }

  const getIpv4Slash24 = (ip: string): string | null => {
    const parts = ip.trim().split(".");
    if (
      parts.length === 4 &&
      parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255)
    ) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
    }
    return null;
  };

  const currentSubnet24 = currentClient.ip
    ? getIpv4Slash24(currentClient.ip)
    : null;

  const handleAddCurrentIp = () => {
    if (!currentClient.ip) {
      message.warning("Could not detect your current IP address.");
      return;
    }
    const existing: string[] = form.getFieldValue("allowedIpRanges") || [];
    if (existing.includes(currentClient.ip)) {
      message.info(`IP ${currentClient.ip} is already in the allowlist.`);
      return;
    }
    form.setFieldsValue({
      allowedIpRanges: [...existing, currentClient.ip],
    });
    message.success(`Added ${currentClient.ip} to allowed IPs.`);
  };

  const handleAddCurrentSubnet = () => {
    if (!currentSubnet24) {
      message.warning("Could not compute /24 subnet for your current IP.");
      return;
    }
    const existing: string[] = form.getFieldValue("allowedIpRanges") || [];
    if (existing.includes(currentSubnet24)) {
      message.info(`Subnet ${currentSubnet24} is already in the allowlist.`);
      return;
    }
    form.setFieldsValue({
      allowedIpRanges: [...existing, currentSubnet24],
    });
    message.success(`Added subnet ${currentSubnet24} to allowed IPs.`);
  };

  const handleUseCurrentGps = async () => {
    setCapturingGps(true);
    try {
      const coords = await requestBrowserGeoCoords();
      const existingRadius = form.getFieldValue("geofenceRadiusMeters");
      form.setFieldsValue({
        geofenceLat: Number(coords.lat.toFixed(6)),
        geofenceLng: Number(coords.lng.toFixed(6)),
        geofenceRadiusMeters: existingRadius || 500,
      });
      message.success("Filled current property coordinates.");
    } catch (err: any) {
      message.error(err?.message || "Failed to detect browser GPS location.");
    } finally {
      setCapturingGps(false);
    }
  };

  const persistPolicy = async (values: any) => {
    setSaving(true);
    try {
      const payload = {
        accessRestrictionEnabled: Boolean(values.accessRestrictionEnabled),
        accessRestrictionMode: values.accessRestrictionMode || "ip_only",
        allowedIpRanges: (values.allowedIpRanges || [])
          .map((s: string) => String(s || "").trim())
          .filter(Boolean),
        allowedCountries: (values.allowedCountries || [])
          .map((s: string) => String(s || "").trim().toUpperCase())
          .filter(Boolean),
        geofenceLat:
          values.geofenceLat !== undefined && values.geofenceLat !== null && values.geofenceLat !== ""
            ? Number(values.geofenceLat)
            : null,
        geofenceLng:
          values.geofenceLng !== undefined && values.geofenceLng !== null && values.geofenceLng !== ""
            ? Number(values.geofenceLng)
            : null,
        geofenceRadiusMeters:
          values.geofenceRadiusMeters !== undefined &&
          values.geofenceRadiusMeters !== null &&
          values.geofenceRadiusMeters !== ""
            ? Number(values.geofenceRadiusMeters)
            : null,
        restrictGuestPairing: Boolean(values.restrictGuestPairing),
        restrictPublicForms: Boolean(values.restrictPublicForms),
        shortLivedMediaUrls: Boolean(values.shortLivedMediaUrls),
      };

      await nobstacleBackendApiInstance({
        url: `/api/v1/company/${targetCompanyId}/access-policy`,
        method: "PATCH",
        data: payload,
      });

      message.success("Company IP & location security policy saved.");
      await fetchPolicy();
    } catch (err: any) {
      const errMsg = err?.response?.data?.message;
      message.error(
        Array.isArray(errMsg)
          ? errMsg.join(", ")
          : errMsg || "Failed to update security policy",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (values: any) => {
    const ipList: string[] = (values.allowedIpRanges || [])
      .map((s: string) => String(s || "").trim())
      .filter(Boolean);
    const requiresIp =
      values.accessRestrictionEnabled &&
      (values.accessRestrictionMode === "ip_only" ||
        values.accessRestrictionMode === "ip_and_location");

    // Warn non-Super Admins before saving if their own current IP is not obviously listed
    if (
      requiresIp &&
      !isSuperAdmin &&
      currentClient.ip &&
      !ipList.some(
        (entry) => entry === currentClient.ip || entry.includes("/"),
      )
    ) {
      Modal.confirm({
        title: "Your current IP is not explicitly listed",
        content: `Your current IP (${currentClient.ip}) is not in the allowlist. Saving now may immediately restrict your current session. Continue anyway?`,
        okText: "Save Anyway",
        okButtonProps: { danger: true },
        onOk: () => persistPolicy(values),
      });
      return;
    }

    await persistPolicy(values);
  };

  return (
    <Spin spinning={loading}>
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <Space>
            <SafetyCertificateOutlined
              style={{ fontSize: 18, color: "#1677ff" }}
            />
            <Title level={5} style={{ margin: 0 }}>
              Network &amp; Location Access Restriction
            </Title>
          </Space>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={fetchPolicy}
            loading={loading}
          >
            Refresh
          </Button>
        </div>

        <Text type="secondary" style={{ fontSize: 13 }}>
          Restrict <strong>Admin &amp; Staff</strong> dashboard accounts
          (WhatsApp contacts, forms, chat history, handover notes, reminders,
          information, and documents) to approved hotel/office IP addresses or
          locations. iPad / Client screens on Guest Wi-Fi stay connected
          automatically unless opted in below. Super Admins always bypass
          restrictions for recovery.
        </Text>

        {currentClient.ip && (
          <Alert
            type="info"
            showIcon
            message={
              <Space wrap size={8}>
                <span>
                  Your current IP: <Text code>{currentClient.ip}</Text>
                  {currentClient.countryCode ? (
                    <>
                      {" "}
                      (<Tag style={{ marginInlineEnd: 0 }}>{currentClient.countryCode}</Tag>)
                    </>
                  ) : null}
                </span>
                <Button
                  size="small"
                  type="link"
                  icon={<PlusOutlined />}
                  onClick={handleAddCurrentIp}
                  style={{ padding: 0, height: "auto" }}
                >
                  Add IP
                </Button>
                {currentSubnet24 && (
                  <Button
                    size="small"
                    type="link"
                    icon={<PlusOutlined />}
                    onClick={handleAddCurrentSubnet}
                    style={{ padding: 0, height: "auto" }}
                  >
                    Add Subnet ({currentSubnet24})
                  </Button>
                )}
              </Space>
            }
          />
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            accessRestrictionEnabled: false,
            accessRestrictionMode: "ip_only",
            allowedIpRanges: [],
            allowedCountries: [],
            restrictGuestPairing: false,
            restrictPublicForms: false,
            shortLivedMediaUrls: true,
          }}
        >
          <Form.Item
            name="accessRestrictionEnabled"
            label="Enable IP / Location Access Restriction"
            valuePropName="checked"
          >
            <Switch checkedChildren="Restricted" unCheckedChildren="Off" />
          </Form.Item>

          {enabled && (
            <>
              <Form.Item
                name="accessRestrictionMode"
                label="Restriction Criteria Mode"
              >
                <Select
                  options={[
                    {
                      value: "ip_only",
                      label: "IP Address / CIDR Only (Recommended for Hotel Wi-Fi / LAN)",
                    },
                    {
                      value: "location_only",
                      label: "Location Only (Country and/or GPS Geofence)",
                    },
                    {
                      value: "ip_or_location",
                      label: "IP Address OR Location",
                    },
                    {
                      value: "ip_and_location",
                      label: "IP Address AND Location (Strictest)",
                    },
                  ]}
                />
              </Form.Item>

              {showIpSection && (
                <Form.Item
                  name="allowedIpRanges"
                  label="Allowed IP Addresses / CIDR Ranges"
                  extra="Enter static IPv4/IPv6 addresses or CIDR blocks (e.g., 203.0.113.10 or 147.161.160.0/23). For corporate proxies like Zscaler or rotating networks, use a /24 or /23 subnet range instead of a single IP."
                >
                  <Select
                    mode="tags"
                    tokenSeparators={[",", " "]}
                    placeholder="e.g. 203.0.113.10 or 203.0.113.0/24"
                    style={{ width: "100%" }}
                  />
                </Form.Item>
              )}

              {showLocationSection && (
                <>
                  <Form.Item
                    name="allowedCountries"
                    label="Allowed Countries (ISO 2-letter codes)"
                    extra="Verified server-side from trusted reverse-proxy country headers (e.g., AE, CH, GB, US)."
                  >
                    <Select
                      mode="tags"
                      options={COMMON_COUNTRY_OPTIONS}
                      placeholder="Select or type 2-letter country codes (e.g. AE)"
                      style={{ width: "100%" }}
                    />
                  </Form.Item>

                  <div
                    style={{
                      background: "#fafafa",
                      border: "1px solid #f0f0f0",
                      borderRadius: 6,
                      padding: 12,
                      marginBottom: 16,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                        flexWrap: "wrap",
                        gap: 8,
                      }}
                    >
                      <Text strong style={{ fontSize: 13 }}>
                        Optional Property GPS Geofence
                      </Text>
                      <Button
                        size="small"
                        icon={<EnvironmentOutlined />}
                        loading={capturingGps}
                        onClick={handleUseCurrentGps}
                      >
                        Use Current GPS Coordinates
                      </Button>
                    </div>
                    <Space wrap size={12} style={{ width: "100%" }}>
                      <Form.Item
                        name="geofenceLat"
                        label="Latitude"
                        style={{ marginBottom: 0, minWidth: 140 }}
                      >
                        <InputNumber
                          placeholder="e.g. 25.2048"
                          min={-90}
                          max={90}
                          step={0.0001}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                      <Form.Item
                        name="geofenceLng"
                        label="Longitude"
                        style={{ marginBottom: 0, minWidth: 140 }}
                      >
                        <InputNumber
                          placeholder="e.g. 55.2708"
                          min={-180}
                          max={180}
                          step={0.0001}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                      <Form.Item
                        name="geofenceRadiusMeters"
                        label="Radius (meters)"
                        style={{ marginBottom: 0, minWidth: 150 }}
                      >
                        <InputNumber
                          placeholder="e.g. 500"
                          min={50}
                          max={500000}
                          step={50}
                          style={{ width: "100%" }}
                        />
                      </Form.Item>
                    </Space>
                  </div>
                </>
              )}

              <Divider style={{ margin: "12px 0" }} />

              <Space direction="vertical" size={6} style={{ width: "100%", marginBottom: 12 }}>
                <Form.Item
                  name="restrictGuestPairing"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Checkbox>
                    Also restrict iPad / Client accounts (User role &amp; paired guest iPads) — leave unchecked if iPads run on Guest Wi-Fi
                  </Checkbox>
                </Form.Item>
                <Form.Item
                  name="restrictPublicForms"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Checkbox>
                    Also restrict public guest form links (/forms/:uuid) to approved network/location
                  </Checkbox>
                </Form.Item>
                <Form.Item
                  name="shortLivedMediaUrls"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Checkbox>
                    Use short-lived media &amp; document links (10 min expiry) so copied links expire quickly off-network
                  </Checkbox>
                </Form.Item>
              </Space>

              {showIpSection && allowedIpRanges.length === 0 && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="Add at least one IP address or CIDR range before saving IP restrictions."
                />
              )}
            </>
          )}

          <Button
            type="primary"
            htmlType="submit"
            icon={<SaveOutlined />}
            loading={saving}
          >
            Save Security Policy
          </Button>
        </Form>

        {auditLogs.length > 0 && (
          <Collapse
            size="small"
            items={[
              {
                key: "audit",
                label: (
                  <Space>
                    <AuditOutlined />
                    <span>Recent Security Activity ({auditLogs.length})</span>
                  </Space>
                ),
                children: (
                  <Table
                    size="small"
                    rowKey="id"
                    pagination={{ pageSize: 5 }}
                    dataSource={auditLogs}
                    scroll={{ x: true }}
                    columns={[
                      {
                        title: "Time",
                        dataIndex: "createdAt",
                        key: "createdAt",
                        render: (v: string) => dayjs(v).format("DD MMM HH:mm"),
                      },
                      {
                        title: "Action",
                        dataIndex: "action",
                        key: "action",
                        render: (v: string) => <Text code>{v}</Text>,
                      },
                      {
                        title: "Status",
                        dataIndex: "allowed",
                        key: "allowed",
                        render: (ok: boolean) => (
                          <Tag color={ok ? "green" : "red"}>
                            {ok ? "Allowed" : "Blocked"}
                          </Tag>
                        ),
                      },
                      {
                        title: "IP",
                        dataIndex: "ipAddress",
                        key: "ipAddress",
                        render: (v: string) => v || "-",
                      },
                      {
                        title: "Details",
                        dataIndex: "reason",
                        key: "reason",
                        ellipsis: true,
                        render: (v: string) => v || "-",
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        )}
      </Space>
    </Spin>
  );
};
