---
slug: rethinking-network-design-and-local-geometry-in-point-cloud
title: "Rethinking Network Design and Local Geometry in Point Cloud: A Simple Residual MLP Framework"
order: 1
featured: true
date: "2022-01-28"
links:
  - label: PDF
    url: https://openreview.net/pdf?id=3Pbra-_u76D
  - label: ArXiv
    url: https://arxiv.org/abs/2202.07123
  - label: OpenReview
    url: https://openreview.net/forum?id=3Pbra-_u76D
  - label: Code
    url: https://github.com/ma-xu/pointMLP-pytorch
media:
  - type: image
    src: /media/images/pointmlp-architecture.png
    alt: PointMLP architecture diagram with geometric affine and residual point blocks
venue: ICLR 2022
authors:
  - name: Xu Ma
    self: false
  - name: Can Qin
    self: false
  - name: Haoxuan You
    self: false
  - name: Haoxi Ran
    self: true
  - name: Yun Fu
    self: false
abstract: A novel perspective on the task of point cloud analysis by introducing a pure-MLP, simple yet effective residual network, called PointMLP.
---

## Authors
Xu Ma, Can Qin, Haoxuan You, **Haoxi Ran**, Yun Fu

## Abstraction
Point cloud analysis is challenging due to irregularity and unordered data structure. 
To capture the 3D geometries, prior works mainly rely on exploring sophisticated local 
geometric extractors, using convolution, graph, or attention mechanisms. These methods, 
however, incur unfavorable latency during inference and the performance saturates over 
the past few years. In this paper, we present a novel perspective on this task. We find 
detailed local geometrical information probably is not the key to point cloud analysis – 
we introduce a pure residual MLP network, called PointMLP, which integrates no local 
geometrical extractors but still performs very competitively. Equipped with a proposed 
lightweight geometric-affine module to stabilize the training, PointMLP delivers the 
new state-of-the-art on multiple datasets. On the real-world ScanObjectNN dataset, our 
method even surpasses the prior best method by 3.3% accuracy. We emphasize PointMLP 
achieves this strong performance without any sophisticated operations, hence leading 
to a prominent inference speed. Compared to most recent CurveNet, PointMLP trains 2× 
faster, tests 7× faster, and is more accurate on ModelNet40 benchmark. We hope our 
PointMLP may help the community towards a better understanding of point cloud analysis.
