import * as React from "react";
import { SubmitHandler, useForm, Controller } from "react-hook-form";
import * as yup from "yup";
import { yupResolver } from "@hookform/resolvers/yup";
import { Form, Input as AntdInput, Button as AntdButton, Row, Col, Card } from "antd";
import { Autocomplete, useJsApiLoader } from "@react-google-maps/api";
import "../../../styles/base.css";

interface SendMapTemplateFormFieldValues {
  origin: string;
  destination: string;
}

const schema = yup.object().shape({
  origin: yup.string().required("Origin address is required"),
  destination: yup.string().required("Destination address is required"),
});

const libraries: any = ["places"];

export const SendDocumentForm: React.FC<{
  onSend: (origin: string, destination: string) => void;
}> = ({ onSend }) => {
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


  const originRef = React.useRef<google.maps.places.Autocomplete | null>(null);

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

  if (!isLoaded) {
    return <p>Loading...</p>;
  }

  return (
    <Card className="customCards">
      <Form layout="inline" onFinish={handleSubmit(onSubmit)} >
        <Row gutter={16} style={{ display: "flex", alignItems: "center", width: "100%" }}>
          <Col xs={24} md={8}>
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
                    <AntdInput {...field} placeholder="Search template" className="customInputHorizontal" />
                  </Autocomplete>
                )}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </Card>
  );
};
