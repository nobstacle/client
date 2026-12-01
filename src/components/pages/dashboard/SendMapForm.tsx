import * as React from "react";
import { SubmitHandler, useForm, Controller } from "react-hook-form";
import * as yup from "yup";
import { yupResolver } from "@hookform/resolvers/yup";
import { Form, Input as AntdInput, Button as AntdButton, Row, Col, Card } from "antd";
import {
  useMapTemplateControllerCreateMapTemplate,
} from "../../../lib/client/api";
import { Autocomplete, useJsApiLoader } from "@react-google-maps/api";
import { SendIcon } from "@/components/icons/SendIcon";
import "../../../styles/base.css";
import { IoQrCode } from "react-icons/io5";

interface SendMapTemplateFormFieldValues {
  origin: string;
  destination: string;
}

const schema = yup.object().shape({
  origin: yup.string().required("Origin address is required"),
  destination: yup.string().required("Destination address is required"),
});

const libraries: any = ["places"];

export const SendMapForm: React.FC<{
  onSend: (origin: string, destination: string) => void;
  onsendQr: (origin: string, destination: string) => void;
}> = ({ onSend, onsendQr }) => {
  const { isLoaded } = useJsApiLoader({
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries: libraries,
    language: "en",
  });

  const {
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<SendMapTemplateFormFieldValues>({
    resolver: yupResolver(schema),
    defaultValues: {
      origin: "",
      destination: "",
    },
  });

  const createMapsTemplate = useMapTemplateControllerCreateMapTemplate();

  const originRef = React.useRef<google.maps.places.Autocomplete | null>(null);
  const destinationRef = React.useRef<google.maps.places.Autocomplete | null>(null);

  const onPlaceChanged = (field: "origin" | "destination", ref: any) => {
    if (ref.current) {
      const place = ref.current.getPlace();
      const address = place?.formatted_address || ref.current?.value || "";
      if (address) {
        setValue(field, address);
      }
    }
  };

  const onSubmit: SubmitHandler<SendMapTemplateFormFieldValues> = (data) => {
    onSend(data.origin, data.destination);
  };

  const handleSendQr: SubmitHandler<SendMapTemplateFormFieldValues> = (data) => onsendQr(data.origin, data.destination);

  if (!isLoaded) {
    return <p>Loading...</p>;
  }

  return (
    <Card className="customCards">
      <Form layout="inline" onFinish={handleSubmit(onSubmit)} >
        <Row gutter={16} style={{ display: "flex", alignItems: "center", width: "100%" }}>
          <Col xs={20} md={8} className="mb-4">
            <Form.Item
              validateStatus={errors.origin ? "error" : ""}
              help={errors.origin?.message}
              style={{ marginBottom: 0 }}
            >
              <Controller
                name="origin"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    onLoad={(ref) => (originRef.current = ref)}
                    onPlaceChanged={() => onPlaceChanged("origin", originRef)}
                  >
                    <AntdInput {...field} placeholder="Origin Address" className="customInputHorizontal" />
                  </Autocomplete>
                )}
              />
            </Form.Item>
          </Col>

          <Col xs={20} md={8} className="mb-4">
            <Form.Item
              validateStatus={errors.destination ? "error" : ""}
              help={errors.destination?.message}
              style={{ marginBottom: 0 }}
            >
              <Controller
                name="destination"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    onLoad={(ref) => (destinationRef.current = ref)}
                    onPlaceChanged={() => onPlaceChanged("destination", destinationRef)}
                  >
                    <AntdInput {...field} placeholder="Destination Address" className="customInputHorizontal" />
                  </Autocomplete>
                )}
              />
            </Form.Item>
          </Col>

          <Col md={4} xs={4} className="mb-4" style={{ display: "flex", gap: "8px" }}>
            <Form.Item style={{ marginBottom: 0 }} >
              <AntdButton
                type="primary"
                htmlType="submit"
                loading={createMapsTemplate.status === "pending"}
                disabled={createMapsTemplate.status === "pending"}
                icon={<SendIcon size={20} />}
                className="headerButton"
              />
            </Form.Item>
            <Form.Item style={{ marginBottom: 0 }} >
              <AntdButton
                type="primary"
                loading={createMapsTemplate.status === "pending"}
                disabled={createMapsTemplate.status === "pending"}
                icon={<IoQrCode size={20} />}
                className="headerButton"
                onClick={handleSubmit(handleSendQr)}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>

    </Card>
  );
};
